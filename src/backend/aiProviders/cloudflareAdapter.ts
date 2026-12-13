import type {
  EditImageRequest,
  EditImageResult,
  HealthCheckResult,
  ImageProviderAdapter,
} from './types.ts';

function isCloudflareConfigured(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim(),
  );
}

export const CLOUDFLARE_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'cloudflare',
    providerLabel: 'Cloudflare Workers AI',
    modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
    modelLabel: 'SD 1.5 Img2Img (Workers AI)',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'free_tier',
    pricingNote: 'Inclui até 10.000 Neurons gratuitos por dia no Cloudflare Workers AI Free Tier.',
    verifiedStatusNote:
      'Aceita imagem base via img2img em Workers AI; use força baixa e valide sempre a preservação da bijuteria.',
    isConfigured: isCloudflareConfigured,
    isVerifiedModel: true,
    async editImage(req: EditImageRequest): Promise<EditImageResult> {
      const startedAt = Date.now();
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
      const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
      if (!accountId || !apiToken) {
        throw new Error(
          'CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN não configurados no servidor.',
        );
      }

      const rawBytes = Array.from(Buffer.from(req.imageBase64, 'base64'));
      const prompt = [
        `Keep the exact original jewelry in the center intact without changing its shape, stones or color.`,
        `Place it naturally in luxury backdrop (${req.sceneName}): ${req.sceneHint}`,
        req.artisticDirection,
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 900);

      const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/runwayml/stable-diffusion-v1-5-img2img`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt,
          image: rawBytes,
          strength: 0.35,
          num_steps: 20,
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (!response.ok) {
        const errText = (await response.text()).slice(0, 260);
        throw new Error(
          `Cloudflare Workers AI devolveu HTTP ${response.status}: ${errText || 'erro ao executar img2img.'}`,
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
            modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
            durationMs: Date.now() - startedAt,
            note: 'Processado via Cloudflare Workers AI (img2img). Valide cuidadosamente na Fase D.',
          };
        }
        throw new Error('Cloudflare Workers AI não devolveu dados de imagem.');
      }

      const outBuf = Buffer.from(await response.arrayBuffer());
      const outMime = contentType.split(';')[0] || 'image/png';
      return {
        dataUrl: `data:${outMime};base64,${outBuf.toString('base64')}`,
        mimeType: outMime,
        providerId: 'cloudflare',
        modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
        durationMs: Date.now() - startedAt,
        note: 'Processado via Cloudflare Workers AI (img2img). Valide cuidadosamente na Fase D.',
      };
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
      const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
      if (!accountId || !apiToken) {
        return {
          ok: false,
          providerId: 'cloudflare',
          modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'CLOUDFLARE_ACCOUNT_ID ou CLOUDFLARE_API_TOKEN em falta no servidor.',
        };
      }
      try {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/models/search?per_page=1`,
          {
            headers: { Authorization: `Bearer ${apiToken}` },
            signal: AbortSignal.timeout(10000),
          },
        );
        return {
          ok: res.ok,
          providerId: 'cloudflare',
          modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: res.ok
            ? 'Credenciais Cloudflare Workers AI válidas e catálogo acessível.'
            : `Cloudflare devolveu HTTP ${res.status} ao verificar Workers AI.`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'cloudflare',
          modelId: '@cf/runwayml/stable-diffusion-v1-5-img2img',
          configured: true,
          durationMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : 'Erro ao contactar Cloudflare Workers AI.',
        };
      }
    },
  },
  {
    providerId: 'cloudflare',
    providerLabel: 'Cloudflare Workers AI',
    modelId: '@cf/black-forest-labs/flux-2-klein-4b',
    modelLabel: 'FLUX.2-klein-4B (Workers AI)',
    supportsImageInput: false,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'unverified',
    pricingNote: 'Disponibilidade e suporte de edição de imagem não confirmados na conta Cloudflare.',
    verifiedStatusNote: 'Modelo não verificado para edição com preservação da bijuteria — desativado até confirmação.',
    isConfigured: isCloudflareConfigured,
    isVerifiedModel: false,
    async editImage(): Promise<EditImageResult> {
      throw new Error('FLUX.2-klein-4B em Workers AI não está verificado para edição com preservação.');
    },
    async healthCheck(): Promise<HealthCheckResult> {
      return {
        ok: false,
        providerId: 'cloudflare',
        modelId: '@cf/black-forest-labs/flux-2-klein-4b',
        configured: isCloudflareConfigured(),
        durationMs: 0,
        message: 'Identificador não verificado no catálogo público de edição Cloudflare Workers AI.',
      };
    },
  },
];
