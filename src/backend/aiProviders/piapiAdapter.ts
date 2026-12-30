import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const PIAPI_KONTEXT_MODEL_ID = 'Qubico/flux1-dev-advanced:kontext';
export const PIAPI_BASE_MODEL = 'Qubico/flux1-dev-advanced';
export const PIAPI_TASK_ENDPOINT = 'https://api.piapi.ai/api/v1/task';

export const PIAPI_DAILY_LIMIT = 5;
export const PIAPI_DAILY_SCOPE = `piapi:${PIAPI_KONTEXT_MODEL_ID}`;

export function isPiApiConfigured(): boolean {
  return Boolean(process.env.PIAPI_API_KEY?.trim());
}

export function isAllowedPiApiUrl(rawUrl: string): boolean {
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
      host.endsWith('theapi.app') ||
      host.endsWith('piapi.ai') ||
      host.endsWith('cloudfront.net') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('storage.googleapis.com') ||
      host.endsWith('r2.dev')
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

function aspectRatioToDimensions(aspectRatio?: EditImageRequest['aspectRatio']): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '16:9':
      return { width: 1280, height: 720 };
    case '4:5':
      return { width: 896, height: 1120 };
    case '1:1':
    default:
      return { width: 1024, height: 1024 };
  }
}

function buildPiApiPrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 220);
  return [
    'Keep the exact jewelry product from the reference image unchanged (same shape, stones, metal color, clasp, proportions, and angle).',
    `Replace only the background with a luxury editorial setting (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Natural contact shadow directly beneath the piece, warm commercial lighting, no text or watermarks.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 750);
}

async function fetchPiApiOutputImage(
  imageUrl: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  if (!isAllowedPiApiUrl(imageUrl)) {
    throw new ProviderExecutionError({
      providerId: 'piapi',
      modelId: PIAPI_KONTEXT_MODEL_ID,
      statusCode: 502,
      retryable: true,
      message: 'URL de saída da PiAPI não pertence a domínio HTTPS autorizado.',
    });
  }
  const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(25000) });
  if (!imgRes.ok) {
    throw new ProviderExecutionError({
      providerId: 'piapi',
      modelId: PIAPI_KONTEXT_MODEL_ID,
      statusCode: imgRes.status,
      retryable: true,
      message: `Falha ao descarregar imagem gerada pela PiAPI (HTTP ${imgRes.status}).`,
    });
  }
  const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
  const bytes = Buffer.from(await imgRes.arrayBuffer());
  return {
    dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
    mimeType: contentType,
  };
}

export async function editWithPiApi(
  req: EditImageRequest,
  options?: { pollTimeoutMs?: number; pollIntervalMs?: number },
): Promise<EditImageResult> {
  const startedAt = Date.now();
  const apiKey = process.env.PIAPI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'piapi',
      modelId: PIAPI_KONTEXT_MODEL_ID,
      statusCode: 503,
      retryable: true,
      message: 'PIAPI_API_KEY não configurada no servidor.',
    });
  }

  const { width, height } = aspectRatioToDimensions(req.aspectRatio);
  const submitRes = await fetch(PIAPI_TASK_ENDPOINT, {
    method: 'POST',
    headers: {
      'X-API-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: PIAPI_BASE_MODEL,
      task_type: 'kontext',
      input: {
        prompt: buildPiApiPrompt(req),
        width,
        height,
        image: toDataUrl(req.imageBase64, req.mimeType),
      },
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
      providerId: 'piapi',
      modelId: PIAPI_KONTEXT_MODEL_ID,
      statusCode: isPaymentBlocked ? 402 : submitRes.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: submitRes.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `PiAPI sem créditos gratuitos disponíveis (HTTP ${submitRes.status}). Bloqueado sem cobrança.`
        : `PiAPI devolveu HTTP ${submitRes.status}: ${safeDetail || 'erro ao submeter tarefa Kontext.'}`,
    });
  }

  const submitJson = (await submitRes.json()) as {
    data?: {
      task_id?: string;
      status?: string;
      output?: { image_url?: string; image_urls?: string[] };
    };
  };

  let imageUrl =
    submitJson.data?.output?.image_url || submitJson.data?.output?.image_urls?.[0];
  const taskId = submitJson.data?.task_id;

  if (!imageUrl && taskId) {
    const pollTimeoutMs = options?.pollTimeoutMs ?? 50000;
    const pollIntervalMs = options?.pollIntervalMs ?? 2000;
    const deadline = Date.now() + pollTimeoutMs;
    const pollUrl = `${PIAPI_TASK_ENDPOINT}/${encodeURIComponent(taskId)}`;

    while (Date.now() < deadline && !imageUrl) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const pollRes = await fetch(pollUrl, {
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(12000),
      });
      if (!pollRes.ok) {
        if (pollRes.status === 402 || pollRes.status === 403 || pollRes.status === 429) {
          throw new ProviderExecutionError({
            providerId: 'piapi',
            modelId: PIAPI_KONTEXT_MODEL_ID,
            statusCode: pollRes.status,
            paymentRequired: pollRes.status === 402,
            rateLimited: pollRes.status === 429,
            retryable: true,
            message: `PiAPI polling devolveu HTTP ${pollRes.status}.`,
          });
        }
        continue;
      }
      const pollJson = (await pollRes.json()) as {
        data?: {
          status?: string;
          output?: { image_url?: string; image_urls?: string[] };
          error?: { message?: string };
        };
      };
      const status = (pollJson.data?.status || '').toLowerCase();
      const candidateUrl =
        pollJson.data?.output?.image_url || pollJson.data?.output?.image_urls?.[0];
      if (candidateUrl && (status === 'completed' || !status)) {
        imageUrl = candidateUrl;
        break;
      }
      if (status === 'failed' || status === 'error') {
        throw new ProviderExecutionError({
          providerId: 'piapi',
          modelId: PIAPI_KONTEXT_MODEL_ID,
          statusCode: 502,
          retryable: true,
          message: `PiAPI terminou em erro: ${redactSensitiveErrorMessage(pollJson.data?.error?.message || status)}.`,
        });
      }
    }
  }

  if (!imageUrl) {
    throw new ProviderExecutionError({
      providerId: 'piapi',
      modelId: PIAPI_KONTEXT_MODEL_ID,
      statusCode: 504,
      retryable: true,
      message: 'PiAPI não devolveu image_url dentro do tempo limite.',
    });
  }

  const fetched = await fetchPiApiOutputImage(imageUrl);
  return {
    dataUrl: fetched.dataUrl,
    mimeType: fetched.mimeType,
    providerId: 'piapi',
    modelId: PIAPI_KONTEXT_MODEL_ID,
    durationMs: Date.now() - startedAt,
    note: `Fundo editado pela PiAPI FLUX Kontext e descarregado de imediato em data URL ($0.02/geração; teto ${PIAPI_DAILY_LIMIT}/dia).`,
  };
}

export const PIAPI_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'piapi',
    providerLabel: 'PiAPI (FLUX Kontext)',
    modelId: PIAPI_KONTEXT_MODEL_ID,
    modelLabel: 'Qubico FLUX.1 Dev Kontext ($0.02)',
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `$0,50 de créditos iniciais ($0,02/geração Kontext); teto interno rigoroso de ${PIAPI_DAILY_LIMIT}/dia.`,
    verifiedStatusNote:
      'Endpoint oficial https://api.piapi.ai/api/v1/task (X-API-Key, model Qubico/flux1-dev-advanced, task_type kontext). Download imediato da saída antes de expirar.',
    dailyLimit: PIAPI_DAILY_LIMIT,
    dailyScope: PIAPI_DAILY_SCOPE,
    finiteCreditsWarning:
      'Créditos finitos ($0,50): health-check não consome créditos; teto de 5 chamadas/dia.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isPiApiConfigured,
    isVerifiedModel: true,
    editImage: editWithPiApi,
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const key = process.env.PIAPI_API_KEY?.trim();
      if (!key) {
        return {
          ok: false,
          providerId: 'piapi',
          modelId: PIAPI_KONTEXT_MODEL_ID,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'PIAPI_API_KEY não configurada no servidor.',
        };
      }
      const looksValidFormat =
        key.length >= 16 && !/\s/.test(key) && !/^your_|example|dummy/i.test(key);
      return {
        ok: looksValidFormat,
        providerId: 'piapi',
        modelId: PIAPI_KONTEXT_MODEL_ID,
        configured: true,
        statusCode: looksValidFormat ? 200 : 400,
        durationMs: Date.now() - startedAt,
        message: looksValidFormat
          ? 'PIAPI_API_KEY presente e formato validado sem gastar créditos finitos (0 créditos consumidos).'
          : 'PIAPI_API_KEY com formato inválido ou espaço em branco.',
      };
    },
  },
];
