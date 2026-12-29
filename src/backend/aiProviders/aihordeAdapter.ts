import {
  buildCombinedEditPrompt,
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const AIHORDE_API_BASE = 'https://aihorde.net/api/v2';
export const AIHORDE_CLIENT_AGENT = 'VASS-ACESSORIOS:1.0:studio@vassbijuterias.workers.dev';
export const AIHORDE_DAILY_LIMIT = 40;

export const AIHORDE_INPAINTING_MODEL = 'stable_diffusion_inpainting';
export const AIHORDE_SDXL_MODEL = 'SDXL 1.0';
export const AIHORDE_SD15_MODEL = 'stable_diffusion';

export const AIHORDE_COMMERCIAL_MODELS: Record<
  string,
  { label: string; license: string; commercialAllowed: boolean; supportsInpainting: boolean }
> = {
  [AIHORDE_INPAINTING_MODEL]: {
    label: 'AI Horde SD Inpainting (Open RAIL-M)',
    license: 'CreativeML Open RAIL-M (uso comercial permitido)',
    commercialAllowed: true,
    supportsInpainting: true,
  },
  [AIHORDE_SDXL_MODEL]: {
    label: 'AI Horde SDXL 1.0 (Open RAIL++-M)',
    license: 'CreativeML Open RAIL++-M (uso comercial permitido)',
    commercialAllowed: true,
    supportsInpainting: false,
  },
  [AIHORDE_SD15_MODEL]: {
    label: 'AI Horde Stable Diffusion 1.5 (Open RAIL-M)',
    license: 'CreativeML Open RAIL-M (uso comercial permitido)',
    commercialAllowed: true,
    supportsInpainting: false,
  },
};

export const AIHORDE_MIN_DENOISING = 0.15;
export const AIHORDE_MAX_DENOISING = 0.35;
export const AIHORDE_DEFAULT_DENOISING = 0.25;

export function clampAiHordeDenoisingStrength(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return AIHORDE_DEFAULT_DENOISING;
  }
  return Math.min(AIHORDE_MAX_DENOISING, Math.max(AIHORDE_MIN_DENOISING, Number(raw.toFixed(2))));
}

export function assertAiHordeAllowedModel(modelId: string): string {
  const entry = AIHORDE_COMMERCIAL_MODELS[modelId];
  if (!entry || !entry.commercialAllowed) {
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId,
      statusCode: 400,
      retryable: false,
      message: `Modelo AI Horde "${modelId}" bloqueado: apenas modelos verificados com licença comercial aberta (Open RAIL-M / RAIL++-M) são permitidos.`,
    });
  }
  return modelId;
}

export function isAiHordeConfigured(): boolean {
  return Boolean(process.env.AIHORDE_API_KEY?.trim());
}

function getAiHordeDimensions(aspectRatio?: EditImageRequest['aspectRatio']): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '4:5':
      return { width: 512, height: 640 };
    case '9:16':
      return { width: 512, height: 896 };
    case '16:9':
      return { width: 768, height: 448 };
    default:
      return { width: 512, height: 512 };
  }
}

function isAllowedAiHordeImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(?:10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
    ) {
      return false;
    }
    return (
      host.endsWith('aihorde.net') ||
      host.endsWith('r2.aihorde.net') ||
      host.endsWith('cloudflarestorage.com') ||
      host.endsWith('backblazeb2.com') ||
      host.endsWith('amazonaws.com')
    );
  } catch {
    return false;
  }
}

async function resolveAiHordeGenerationImage(
  imgPayload: string,
  modelId: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  const trimmed = imgPayload.trim();
  if (trimmed.startsWith('data:image/')) {
    const mimeType = trimmed.slice(5).split(';')[0] || 'image/webp';
    return { dataUrl: trimmed, mimeType };
  }
  if (/^https:\/\//i.test(trimmed)) {
    if (!isAllowedAiHordeImageUrl(trimmed)) {
      throw new ProviderExecutionError({
        providerId: 'aihorde',
        modelId,
        statusCode: 502,
        retryable: true,
        message: 'URL de imagem devolvido pelo AI Horde fora dos domínios autorizados.',
      });
    }
    const res = await fetch(trimmed, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      throw new ProviderExecutionError({
        providerId: 'aihorde',
        modelId,
        statusCode: res.status,
        retryable: true,
        message: `Falha ao descarregar imagem gerada pelo AI Horde (HTTP ${res.status}).`,
      });
    }
    const contentType = (res.headers.get('content-type') || 'image/webp').split(';')[0];
    const bytes = Buffer.from(await res.arrayBuffer());
    return {
      dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
      mimeType: contentType,
    };
  }
  return {
    dataUrl: `data:image/webp;base64,${trimmed}`,
    mimeType: 'image/webp',
  };
}

async function submitAndPollAiHordeJob(params: {
  modelId: string;
  payload: Record<string, unknown>;
  pollTimeoutMs?: number;
  pollIntervalMs?: number;
}): Promise<{ dataUrl: string; mimeType: string; kudosCost?: number }> {
  const safeModel = assertAiHordeAllowedModel(params.modelId);
  const apiKey = process.env.AIHORDE_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: 503,
      retryable: true,
      message: 'AIHORDE_API_KEY não configurada no servidor.',
    });
  }

  const submitRes = await fetch(`${AIHORDE_API_BASE}/generate/async`, {
    method: 'POST',
    headers: {
      apikey: apiKey,
      'Client-Agent': AIHORDE_CLIENT_AGENT,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params.payload),
    signal: AbortSignal.timeout(15000),
  });

  if (!submitRes.ok) {
    const detail = redactSensitiveErrorMessage((await submitRes.text()).slice(0, 240));
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: submitRes.status,
      rateLimited: submitRes.status === 429,
      retryable: true,
      message: `AI Horde (${safeModel}) recusou submissão HTTP ${submitRes.status}: ${detail || 'erro na fila.'}`,
    });
  }

  const submitted = (await submitRes.json()) as { id?: string; kudos?: number; message?: string };
  const jobId = submitted.id?.trim();
  if (!jobId) {
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: 'AI Horde não devolveu identificador de tarefa.',
    });
  }

  const pollTimeoutMs = params.pollTimeoutMs ?? 24000;
  const pollIntervalMs = params.pollIntervalMs ?? 2000;
  const deadline = Date.now() + pollTimeoutMs;
  let done = false;

  while (Date.now() < deadline) {
    const checkRes = await fetch(`${AIHORDE_API_BASE}/generate/check/${encodeURIComponent(jobId)}`, {
      headers: {
        'Client-Agent': AIHORDE_CLIENT_AGENT,
      },
      signal: AbortSignal.timeout(8000),
    });

    if (checkRes.ok) {
      const checkJson = (await checkRes.json()) as {
        done?: boolean;
        faulted?: boolean;
        is_possible?: boolean;
      };
      if (checkJson.faulted) {
        throw new ProviderExecutionError({
          providerId: 'aihorde',
          modelId: safeModel,
          statusCode: 502,
          retryable: true,
          message: 'A tarefa AI Horde falhou na fila de processamento.',
        });
      }
      if (checkJson.is_possible === false) {
        throw new ProviderExecutionError({
          providerId: 'aihorde',
          modelId: safeModel,
          statusCode: 503,
          retryable: true,
          message: `Nenhum worker disponível neste momento no AI Horde para ${safeModel}.`,
        });
      }
      if (checkJson.done) {
        done = true;
        break;
      }
    }

    if (Date.now() + pollIntervalMs >= deadline) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  if (!done) {
    void fetch(`${AIHORDE_API_BASE}/generate/status/${encodeURIComponent(jobId)}`, {
      method: 'DELETE',
      headers: { apikey: apiKey, 'Client-Agent': AIHORDE_CLIENT_AGENT },
    }).catch(() => undefined);

    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: 504,
      retryable: true,
      message: `Tempo limite (${Math.round(pollTimeoutMs / 1000)}s) atingido na fila AI Horde (${safeModel}).`,
    });
  }

  const statusRes = await fetch(
    `${AIHORDE_API_BASE}/generate/status/${encodeURIComponent(jobId)}`,
    {
      headers: {
        'Client-Agent': AIHORDE_CLIENT_AGENT,
      },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!statusRes.ok) {
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: statusRes.status,
      retryable: true,
      message: `Falha ao obter estado final AI Horde (HTTP ${statusRes.status}).`,
    });
  }

  const statusJson = (await statusRes.json()) as {
    generations?: Array<{ img?: string; censored?: boolean }>;
  };
  const firstImg = statusJson.generations?.[0]?.img;
  if (!firstImg) {
    throw new ProviderExecutionError({
      providerId: 'aihorde',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `AI Horde concluiu a tarefa (${safeModel}) sem devolver imagem.`,
    });
  }

  const resolved = await resolveAiHordeGenerationImage(firstImg, safeModel);
  return { ...resolved, kudosCost: submitted.kudos };
}

export async function generateAiHordeTxt2Img(params: {
  prompt: string;
  modelId?: string;
  aspectRatio?: EditImageRequest['aspectRatio'];
  pollTimeoutMs?: number;
  pollIntervalMs?: number;
}): Promise<EditImageResult> {
  const startedAt = Date.now();
  const safeModel = assertAiHordeAllowedModel(params.modelId || AIHORDE_SDXL_MODEL);
  const { width, height } = getAiHordeDimensions(params.aspectRatio);
  const out = await submitAndPollAiHordeJob({
    modelId: safeModel,
    pollTimeoutMs: params.pollTimeoutMs,
    pollIntervalMs: params.pollIntervalMs,
    payload: {
      prompt: params.prompt.slice(0, 950),
      models: [safeModel],
      r2: true,
      shared: false,
      nsfw: false,
      censor_nsfw: true,
      params: {
        width,
        height,
        steps: 24,
        cfg_scale: 7,
      },
    },
  });

  return {
    dataUrl: out.dataUrl,
    mimeType: out.mimeType,
    providerId: 'aihorde',
    modelId: safeModel,
    durationMs: Date.now() - startedAt,
    note: `Cenário txt2img gerado no AI Horde (${safeModel}; licença comercial aberta).`,
  };
}

function createAiHordeEditAdapter(modelId: string): ImageProviderAdapter {
  const meta = AIHORDE_COMMERCIAL_MODELS[modelId];
  return {
    providerId: 'aihorde',
    providerLabel: 'AI Horde (Kudos Free)',
    modelId,
    modelLabel: meta.label,
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: meta.supportsInpainting,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'free_tier',
    pricingNote: `Gratuito por fila/kudos; denoising travado em ${AIHORDE_MIN_DENOISING}–${AIHORDE_MAX_DENOISING} (padrão ${AIHORDE_DEFAULT_DENOISING}); teto interno ${AIHORDE_DAILY_LIMIT}/dia.`,
    verifiedStatusNote: meta.supportsInpainting
      ? 'Modo inpainting (só fundo quando há máscara) ou img2img com denoising conservador 0.15–0.35 para preservar a bijuteria.'
      : 'Img2Img + suporte txt2img em fila assíncrona com polling e timeout limitado (denoising 0.15–0.35).',
    dailyLimit: AIHORDE_DAILY_LIMIT,
    dailyScope: `aihorde:${modelId}`,
    licenseNote: meta.license,
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isAiHordeConfigured,
    isVerifiedModel: true,
    async editImage(
      req: EditImageRequest,
      options?: { pollTimeoutMs?: number; pollIntervalMs?: number },
    ): Promise<EditImageResult> {
      const startedAt = Date.now();
      const safeDenoising = clampAiHordeDenoisingStrength(req.denoisingStrength);
      const { width, height } = getAiHordeDimensions(req.aspectRatio);
      const sourceImage = req.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
      const sourceMask = req.maskBase64
        ? req.maskBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim()
        : undefined;
      const useInpainting = Boolean(sourceMask);
      const combinedPrompt = [
        buildCombinedEditPrompt(req),
        useInpainting
          ? 'INPAINTING ESTRITO: alterar exclusivamente o fundo na máscara, mantendo a peça original 100% intocada.'
          : `IMG2IMG CONSERVADOR (denoising=${safeDenoising}): preservar a peça e ajustar apenas ambiente/fundo.`,
      ]
        .join('\n')
        .slice(0, 980);

      const payload: Record<string, unknown> = {
        prompt: `${combinedPrompt} ### distorted jewelry, altered stone color, watermark, text`,
        models: [modelId],
        source_image: sourceImage,
        source_processing: useInpainting ? 'inpainting' : 'img2img',
        ...(sourceMask ? { source_mask: sourceMask } : {}),
        r2: true,
        shared: false,
        nsfw: false,
        censor_nsfw: true,
        params: {
          width,
          height,
          steps: 24,
          cfg_scale: 7,
          denoising_strength: safeDenoising,
        },
      };

      const out = await submitAndPollAiHordeJob({
        modelId,
        payload,
        pollTimeoutMs: options?.pollTimeoutMs,
        pollIntervalMs: options?.pollIntervalMs,
      });

      return {
        dataUrl: out.dataUrl,
        mimeType: out.mimeType,
        providerId: 'aihorde',
        modelId,
        durationMs: Date.now() - startedAt,
        note: `Edição ${useInpainting ? 'inpainting só fundo' : 'img2img'} concluída no AI Horde (${modelId}, denoising ${safeDenoising}; ${meta.license}).`,
      };
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.AIHORDE_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'aihorde',
          modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'AIHORDE_API_KEY não configurada no servidor.',
        };
      }
      try {
        const res = await fetch(`${AIHORDE_API_BASE}/find_user`, {
          headers: {
            apikey: apiKey,
            'Client-Agent': AIHORDE_CLIENT_AGENT,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'aihorde',
            modelId,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `AI Horde devolveu HTTP ${res.status} ao validar conta (0 kudos gastos).`,
          };
        }
        const userJson = (await res.json()) as { username?: string; kudos?: number };
        return {
          ok: true,
          providerId: 'aihorde',
          modelId,
          configured: true,
          statusCode: 200,
          durationMs: Date.now() - startedAt,
          message: `Conta AI Horde ativa (${userJson.username || 'registo válido'}, kudos: ${Math.round(Number(userJson.kudos ?? 0))}; 0 kudos gastos no teste; licença comercial OK).`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'aihorde',
          modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const AIHORDE_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createAiHordeEditAdapter(AIHORDE_INPAINTING_MODEL),
  createAiHordeEditAdapter(AIHORDE_SDXL_MODEL),
  createAiHordeEditAdapter(AIHORDE_SD15_MODEL),
];
