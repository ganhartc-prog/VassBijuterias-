import type {
  EditImageRequest,
  EditImageResult,
  HealthCheckResult,
  ImageProviderAdapter,
} from './types.ts';

export interface CloudflareAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

let activeCloudflareAiBinding: CloudflareAiBinding | null = null;

export function setCloudflareAiBinding(binding?: CloudflareAiBinding | null): void {
  activeCloudflareAiBinding = binding && typeof binding.run === 'function' ? binding : null;
}

export function hasCloudflareAiBinding(): boolean {
  return activeCloudflareAiBinding !== null;
}

function hasCloudflareRestCredentials(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim(),
  );
}

function isCloudflareConfigured(): boolean {
  return hasCloudflareAiBinding() || hasCloudflareRestCredentials();
}

function buildMultipartPayload(form: FormData): {
  body: ReadableStream<Uint8Array> | null;
  contentType: string;
} {
  const req = new Request('http://workers-ai.local/run', {
    method: 'POST',
    body: form,
  });
  return {
    body: req.body,
    contentType: req.headers.get('content-type') || 'multipart/form-data',
  };
}

function detectImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'image/png';
}

async function normalizeCloudflareAiOutputToDataUrl(result: unknown): Promise<{
  dataUrl: string;
  mimeType: string;
}> {
  if (result instanceof Uint8Array) {
    const mimeType = detectImageMime(result);
    return {
      dataUrl: `data:${mimeType};base64,${Buffer.from(result).toString('base64')}`,
      mimeType,
    };
  }
  if (result instanceof ArrayBuffer) {
    const bytes = new Uint8Array(result);
    const mimeType = detectImageMime(bytes);
    return {
      dataUrl: `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`,
      mimeType,
    };
  }
  if (typeof ReadableStream !== 'undefined' && result instanceof ReadableStream) {
    const reader = result.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    const mimeType = detectImageMime(merged);
    return {
      dataUrl: `data:${mimeType};base64,${Buffer.from(merged).toString('base64')}`,
      mimeType,
    };
  }
  if (result && typeof result === 'object' && 'image' in result) {
    const imgVal = (result as { image?: unknown }).image;
    if (typeof imgVal === 'string' && imgVal.length > 0) {
      const isDataUrl = imgVal.startsWith('data:');
      const mimeType = isDataUrl
        ? (imgVal.slice(5).split(';')[0] || 'image/png')
        : 'image/png';
      return {
        dataUrl: isDataUrl ? imgVal : `data:${mimeType};base64,${imgVal}`,
        mimeType,
      };
    }
  }
  throw new Error('Cloudflare Workers AI (binding env.AI) não devolveu dados de imagem.');
}

function extractCloudflareErrorInfo(err: unknown): { statusCode?: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Erro Cloudflare Workers AI.');
  const statusMatch = raw.match(/\b(400|401|402|403|404|410|429|500|502|503)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : undefined;
  return { statusCode, message: raw.slice(0, 320) };
}

export const CLOUDFLARE_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'cloudflare',
    providerLabel: 'Cloudflare Workers AI',
    modelId: '@cf/black-forest-labs/flux-2-klein-4b',
    modelLabel: 'FLUX.2-klein-4B (Workers AI)',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: true,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'free_tier',
    pricingNote:
      'Substituto oficial do SD 1.5 Img2Img no Workers AI (4 passos fixos, menor consumo de Neurons no Free Tier 10.000/dia; sem fallback pago).',
    verifiedStatusNote:
      'Usa o binding nativo env.AI com multipart/form-data (input_image_0) e fallback REST por CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN. Valide sempre a preservação da bijuteria.',
    isConfigured: isCloudflareConfigured,
    isVerifiedModel: true,
    async editImage(req: EditImageRequest): Promise<EditImageResult> {
      const startedAt = Date.now();
      const prompt = [
        'Keep the exact original jewelry intact without changing its shape, stones, metal tone or proportions.',
        `Place it naturally in a refined studio backdrop (${req.sceneName}): ${req.sceneHint}`,
        req.artisticDirection,
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 900);

      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', '1024');
      form.append('height', '1024');
      const imgBytes = new Uint8Array(Buffer.from(req.imageBase64, 'base64'));
      const ext =
        req.mimeType === 'image/jpeg' ? 'jpg' : req.mimeType === 'image/webp' ? 'webp' : 'png';
      form.append('input_image_0', new Blob([imgBytes], { type: req.mimeType }), `piece.${ext}`);

      if (activeCloudflareAiBinding) {
        const multipart = buildMultipartPayload(form);
        const aiResult = await activeCloudflareAiBinding.run(
          '@cf/black-forest-labs/flux-2-klein-4b',
          { multipart },
        );
        const normalized = await normalizeCloudflareAiOutputToDataUrl(aiResult);
        return {
          dataUrl: normalized.dataUrl,
          mimeType: normalized.mimeType,
          providerId: 'cloudflare',
          modelId: '@cf/black-forest-labs/flux-2-klein-4b',
          durationMs: Date.now() - startedAt,
          note: 'Processado via binding Cloudflare Workers AI (env.AI, FLUX.2-klein-4B multipart). Valide cuidadosamente na Fase D.',
        };
      }

      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
      const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
      if (!accountId || !apiToken) {
        throw new Error(
          'Binding env.AI indisponível e CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN não configurados no servidor.',
        );
      }

      const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
        body: form,
        signal: AbortSignal.timeout(45000),
      });

      if (!response.ok) {
        const errText = (await response.text()).slice(0, 260);
        throw new Error(
          `Cloudflare Workers AI (flux-2-klein-4b) devolveu HTTP ${response.status}: ${errText || 'erro ao executar edição.'}`,
        );
      }

      const contentType = response.headers.get('content-type') || 'image/png';
      if (contentType.includes('application/json')) {
        const parsed = (await response.json()) as {
          errors?: Array<{ message?: string }>;
          result?: { image?: string };
        };
        if (parsed.errors?.length) {
          throw new Error(parsed.errors[0].message || 'Erro Cloudflare Workers AI.');
        }
        if (parsed.result?.image) {
          return {
            dataUrl: `data:image/png;base64,${parsed.result.image}`,
            mimeType: 'image/png',
            providerId: 'cloudflare',
            modelId: '@cf/black-forest-labs/flux-2-klein-4b',
            durationMs: Date.now() - startedAt,
            note: 'Processado via Cloudflare Workers AI REST (FLUX.2-klein-4B multipart). Valide cuidadosamente na Fase D.',
          };
        }
        throw new Error('Cloudflare Workers AI não devolveu dados de imagem.');
      }

      const outBytes = new Uint8Array(await response.arrayBuffer());
      const outMime = contentType.split(';')[0] || detectImageMime(outBytes);
      return {
        dataUrl: `data:${outMime};base64,${Buffer.from(outBytes).toString('base64')}`,
        mimeType: outMime,
        providerId: 'cloudflare',
        modelId: '@cf/black-forest-labs/flux-2-klein-4b',
        durationMs: Date.now() - startedAt,
        note: 'Processado via Cloudflare Workers AI REST (FLUX.2-klein-4B multipart). Valide cuidadosamente na Fase D.',
      };
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const form = new FormData();
      form.append('prompt', 'plain warm cream minimalist studio background');
      form.append('width', '512');
      form.append('height', '512');

      if (activeCloudflareAiBinding) {
        try {
          const multipart = buildMultipartPayload(form);
          const aiResult = await activeCloudflareAiBinding.run(
            '@cf/black-forest-labs/flux-2-klein-4b',
            { multipart },
          );
          await normalizeCloudflareAiOutputToDataUrl(aiResult);
          return {
            ok: true,
            providerId: 'cloudflare',
            modelId: '@cf/black-forest-labs/flux-2-klein-4b',
            configured: true,
            statusCode: 200,
            durationMs: Date.now() - startedAt,
            message:
              'Chamada mínima real via binding env.AI (FLUX.2-klein-4B, 512x512) concluída com sucesso.',
          };
        } catch (err) {
          const info = extractCloudflareErrorInfo(err);
          return {
            ok: false,
            providerId: 'cloudflare',
            modelId: '@cf/black-forest-labs/flux-2-klein-4b',
            configured: true,
            statusCode: info.statusCode,
            durationMs: Date.now() - startedAt,
            message: `Erro Workers AI (env.AI): ${info.message}`,
          };
        }
      }

      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
      const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
      if (!accountId || !apiToken) {
        return {
          ok: false,
          providerId: 'cloudflare',
          modelId: '@cf/black-forest-labs/flux-2-klein-4b',
          configured: false,
          durationMs: Date.now() - startedAt,
          message:
            'Binding env.AI ausente e CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN em falta no servidor.',
        };
      }

      try {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiToken}` },
            body: form,
            signal: AbortSignal.timeout(30000),
          },
        );
        if (!res.ok) {
          const errText = (await res.text()).slice(0, 260);
          return {
            ok: false,
            providerId: 'cloudflare',
            modelId: '@cf/black-forest-labs/flux-2-klein-4b',
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `Cloudflare Workers AI devolveu HTTP ${res.status}: ${errText || 'erro ao testar flux-2-klein-4b.'}`,
          };
        }
        return {
          ok: true,
          providerId: 'cloudflare',
          modelId: '@cf/black-forest-labs/flux-2-klein-4b',
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message:
            'Chamada mínima real REST (FLUX.2-klein-4B, 512x512) concluída com sucesso.',
        };
      } catch (err) {
        const info = extractCloudflareErrorInfo(err);
        return {
          ok: false,
          providerId: 'cloudflare',
          modelId: '@cf/black-forest-labs/flux-2-klein-4b',
          configured: true,
          statusCode: info.statusCode,
          durationMs: Date.now() - startedAt,
          message: info.message,
        };
      }
    },
  },
  {
    providerId: 'cloudflare',
    providerLabel: 'Cloudflare Workers AI',
    modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
    modelLabel: 'SD 1.5 Img2Img (Descontinuado)',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'unverified',
    pricingNote:
      'Descontinuado pela Cloudflare em 20/11/2026 (HTTP 410 Gone, código 5028). Substituto recomendado: @cf/black-forest-labs/flux-2-klein-4b.',
    verifiedStatusNote:
      'Modelo retirado de serviço pela Cloudflare Workers AI em 20/11/2026. Marcado como não verificado para não aparecer como disponível nem desperdiçar quota.',
    isConfigured: isCloudflareConfigured,
    isVerifiedModel: false,
    async editImage(): Promise<EditImageResult> {
      throw new Error(
        'O modelo @cf/runwayml/stable-diffusion-v1-5-img2img foi descontinuado pela Cloudflare em 20/11/2026 (HTTP 410 Gone, código 5028). Utilize @cf/black-forest-labs/flux-2-klein-4b.',
      );
    },
    async healthCheck(): Promise<HealthCheckResult> {
      return {
        ok: false,
        providerId: 'cloudflare',
        modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
        configured: isCloudflareConfigured(),
        statusCode: 410,
        durationMs: 0,
        message:
          'Descontinuado pela Cloudflare Workers AI em 20/11/2026 (HTTP 410 Gone, código 5028). Utilize @cf/black-forest-labs/flux-2-klein-4b (Free Tier, multipart/form-data).',
      };
    },
  },
];
