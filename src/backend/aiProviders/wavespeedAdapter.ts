import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const WAVESPEED_ULTRA_FAST_MODEL = 'wavespeed-ai/flux-kontext-dev-ultra-fast';
export const WAVESPEED_DEV_MODEL = 'wavespeed-ai/flux-kontext-dev';
export const WAVESPEED_PRO_MODEL = 'wavespeed-ai/flux-kontext-pro';

export const WAVESPEED_BASE_URL = 'https://api.wavespeed.ai/api/v3';
export const WAVESPEED_DAILY_LIMIT = 5;
export const WAVESPEED_DAILY_SCOPE = 'wavespeed:all';

export const WAVESPEED_ALLOWED_MODELS = new Set<string>([
  WAVESPEED_ULTRA_FAST_MODEL,
  WAVESPEED_DEV_MODEL,
  WAVESPEED_PRO_MODEL,
]);

export function assertWaveSpeedAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!WAVESPEED_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'wavespeed',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo WaveSpeed "${trimmed}" fora da allowlist FLUX Kontext permitida.`,
    });
  }
  return trimmed;
}

export function isWaveSpeedConfigured(): boolean {
  return Boolean(process.env.WAVESPEED_API_KEY?.trim());
}

export function isAllowedWaveSpeedUrl(rawUrl: string): boolean {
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
      host.endsWith('wavespeed.ai') ||
      host.endsWith('cloudfront.net') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('r2.dev') ||
      host.endsWith('storage.googleapis.com')
    );
  } catch {
    return false;
  }
}

function toDataUrl(imageBase64: string, mimeType: string): string {
  const trimmed = imageBase64.trim();
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed)) {
    return trimmed;
  }
  const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  return `data:${safeMime};base64,${trimmed}`;
}

function buildWaveSpeedPrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 220);
  return [
    'Preserve the exact jewelry piece from the input photo without altering shape, stones, metal color, clasp, or angle.',
    `Place it on a luxury editorial commercial background (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Realistic soft contact shadow beneath the piece, zero text or watermarks.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 750);
}

async function resolveWaveSpeedOutput(
  outputItem: string,
  modelId: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(outputItem)) {
    const match = outputItem.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
    return {
      dataUrl: outputItem,
      mimeType: match?.[1]?.toLowerCase() || 'image/png',
    };
  }
  if (/^https:\/\//i.test(outputItem)) {
    if (!isAllowedWaveSpeedUrl(outputItem)) {
      throw new ProviderExecutionError({
        providerId: 'wavespeed',
        modelId,
        statusCode: 502,
        retryable: true,
        message: 'URL de saída da WaveSpeed não pertence a domínio HTTPS autorizado.',
      });
    }
    const imgRes = await fetch(outputItem, { signal: AbortSignal.timeout(25000) });
    if (!imgRes.ok) {
      throw new ProviderExecutionError({
        providerId: 'wavespeed',
        modelId,
        statusCode: imgRes.status,
        retryable: true,
        message: `Falha ao transferir imagem da WaveSpeed (HTTP ${imgRes.status}).`,
      });
    }
    const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
    const bytes = Buffer.from(await imgRes.arrayBuffer());
    return {
      dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
      mimeType: contentType,
    };
  }
  // Base64 puro sem prefixo data:
  return {
    dataUrl: `data:image/png;base64,${outputItem}`,
    mimeType: 'image/png',
  };
}

export async function editWithWaveSpeed(
  req: EditImageRequest,
  modelId: string = WAVESPEED_ULTRA_FAST_MODEL,
  options?: { pollTimeoutMs?: number; pollIntervalMs?: number },
): Promise<EditImageResult> {
  const startedAt = Date.now();
  const safeModel = assertWaveSpeedAllowedModel(modelId);

  const apiKey = process.env.WAVESPEED_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'wavespeed',
      modelId: safeModel,
      statusCode: 503,
      retryable: true,
      message: 'WAVESPEED_API_KEY em falta (registo bloqueado por Turnstile).',
    });
  }

  const submitRes = await fetch(`${WAVESPEED_BASE_URL}/${safeModel}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: buildWaveSpeedPrompt(req),
      image: toDataUrl(req.imageBase64, req.mimeType),
      enable_base64_output: true,
      enable_sync_mode: false,
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!submitRes.ok) {
    const rawErr = (await submitRes.text()).slice(0, 260);
    const safeDetail = redactSensitiveErrorMessage(rawErr);
    const isPaymentBlocked =
      submitRes.status === 402 ||
      /payment|credit|billing|insufficient|balance/i.test(safeDetail);
    throw new ProviderExecutionError({
      providerId: 'wavespeed',
      modelId: safeModel,
      statusCode: isPaymentBlocked ? 402 : submitRes.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: submitRes.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `WaveSpeed (${safeModel}) sem créditos gratuitos (HTTP ${submitRes.status}). Bloqueado sem cobrança.`
        : `WaveSpeed (${safeModel}) devolveu HTTP ${submitRes.status}: ${safeDetail || 'erro ao submeter tarefa.'}`,
    });
  }

  const submitJson = (await submitRes.json()) as {
    data?: { id?: string; status?: string; outputs?: string[] };
    id?: string;
    outputs?: string[];
  };

  let outputs = submitJson.data?.outputs ?? submitJson.outputs;
  const predictionId = submitJson.data?.id ?? submitJson.id;

  if ((!outputs || outputs.length === 0) && predictionId) {
    const pollTimeoutMs = options?.pollTimeoutMs ?? 45000;
    const pollIntervalMs = options?.pollIntervalMs ?? 1500;
    const deadline = Date.now() + pollTimeoutMs;
    const pollUrl = `${WAVESPEED_BASE_URL}/predictions/${encodeURIComponent(predictionId)}/result`;

    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const pollRes = await fetch(pollUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!pollRes.ok) {
        if (pollRes.status === 402 || pollRes.status === 403 || pollRes.status === 429) {
          throw new ProviderExecutionError({
            providerId: 'wavespeed',
            modelId: safeModel,
            statusCode: pollRes.status,
            paymentRequired: pollRes.status === 402,
            rateLimited: pollRes.status === 429,
            retryable: true,
            message: `WaveSpeed polling devolveu HTTP ${pollRes.status}.`,
          });
        }
        continue;
      }
      const pollJson = (await pollRes.json()) as {
        data?: { status?: string; outputs?: string[]; error?: string };
      };
      const status = (pollJson.data?.status || '').toLowerCase();
      if (pollJson.data?.outputs && pollJson.data.outputs.length > 0 && status === 'completed') {
        outputs = pollJson.data.outputs;
        break;
      }
      if (status === 'failed' || status === 'cancelled') {
        throw new ProviderExecutionError({
          providerId: 'wavespeed',
          modelId: safeModel,
          statusCode: 502,
          retryable: true,
          message: `WaveSpeed (${safeModel}) terminou em erro: ${redactSensitiveErrorMessage(pollJson.data?.error || status)}.`,
        });
      }
    }
  }

  const firstOutput = outputs?.[0];
  if (!firstOutput || typeof firstOutput !== 'string') {
    throw new ProviderExecutionError({
      providerId: 'wavespeed',
      modelId: safeModel,
      statusCode: 504,
      retryable: true,
      message: `WaveSpeed (${safeModel}) não devolveu imagem dentro do tempo limite.`,
    });
  }

  const resolved = await resolveWaveSpeedOutput(firstOutput, safeModel);
  return {
    dataUrl: resolved.dataUrl,
    mimeType: resolved.mimeType,
    providerId: 'wavespeed',
    modelId: safeModel,
    durationMs: Date.now() - startedAt,
    note: `Fundo editado pela WaveSpeed (${safeModel}) e guardado imediatamente em data URL (teto ${WAVESPEED_DAILY_LIMIT}/dia).`,
  };
}

function createWaveSpeedAdapter(config: {
  modelId: string;
  modelLabel: string;
  priceLabel: string;
}): ImageProviderAdapter {
  return {
    providerId: 'wavespeed',
    providerLabel: 'WaveSpeed (FLUX Kontext)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `$1 elegíveis sem cartão (${config.priceLabel}); teto interno ${WAVESPEED_DAILY_LIMIT}/dia partilhado na WaveSpeed.`,
    verifiedStatusNote:
      'Suporte pronto via https://api.wavespeed.ai/api/v3. Atualmente em espera: WAVESPEED_API_KEY em falta (registo bloqueado por Turnstile).',
    dailyLimit: WAVESPEED_DAILY_LIMIT,
    dailyScope: WAVESPEED_DAILY_SCOPE,
    finiteCreditsWarning:
      'Créditos finitos ($1 elegíveis): health-check não consome créditos; teto de 5 chamadas/dia.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isWaveSpeedConfigured,
    isVerifiedModel: true,
    editImage: (req) => editWithWaveSpeed(req, config.modelId),
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const key = process.env.WAVESPEED_API_KEY?.trim();
      if (!key) {
        return {
          ok: false,
          providerId: 'wavespeed',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'WAVESPEED_API_KEY em falta (registo bloqueado por Turnstile).',
        };
      }
      const looksValidFormat =
        key.length >= 16 && !/\s/.test(key) && !/^your_|example|dummy/i.test(key);
      return {
        ok: looksValidFormat,
        providerId: 'wavespeed',
        modelId: config.modelId,
        configured: true,
        statusCode: looksValidFormat ? 200 : 400,
        durationMs: Date.now() - startedAt,
        message: looksValidFormat
          ? 'WAVESPEED_API_KEY presente e formato validado sem gastar créditos finitos (0 créditos consumidos).'
          : 'WAVESPEED_API_KEY com formato inválido ou espaço em branco.',
      };
    },
  };
}

export const WAVESPEED_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createWaveSpeedAdapter({
    modelId: WAVESPEED_ULTRA_FAST_MODEL,
    modelLabel: 'FLUX Kontext Ultra-Fast ($0.02)',
    priceLabel: '$0.02/edição',
  }),
  createWaveSpeedAdapter({
    modelId: WAVESPEED_DEV_MODEL,
    modelLabel: 'FLUX Kontext Dev ($0.025)',
    priceLabel: '$0.025/edição',
  }),
  createWaveSpeedAdapter({
    modelId: WAVESPEED_PRO_MODEL,
    modelLabel: 'FLUX Kontext Pro ($0.04)',
    priceLabel: '$0.04/edição',
  }),
];
