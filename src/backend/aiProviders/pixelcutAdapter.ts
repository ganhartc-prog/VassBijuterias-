import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const PIXELCUT_GENERATE_BG_MODEL_ID = 'pixelcut/generate-background-v1';
export const PIXELCUT_REMOVE_BG_MODEL_ID = 'pixelcut/remove-background-v1';

export const PIXELCUT_GENERATE_BG_ENDPOINT =
  'https://api.developer.pixelcut.ai/v1/generate-background';
export const PIXELCUT_REMOVE_BG_ENDPOINT =
  'https://api.developer.pixelcut.ai/v1/remove-background';

export const PIXELCUT_DAILY_LIMIT = 5;
export const PIXELCUT_DAILY_SCOPE = 'pixelcut:all';

export const PIXELCUT_ALLOWED_MODELS = new Set<string>([
  PIXELCUT_GENERATE_BG_MODEL_ID,
  PIXELCUT_REMOVE_BG_MODEL_ID,
]);

export function assertPixelcutAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!PIXELCUT_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Pixelcut "${trimmed}" fora da allowlist gratuita.`,
    });
  }
  return trimmed;
}

export function isPixelcutConfigured(): boolean {
  return Boolean(process.env.PIXELCUT_API_KEY?.trim());
}

export function isAllowedPixelcutUrl(rawUrl: string): boolean {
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
      host.endsWith('pixelcut.ai') ||
      host.endsWith('pixelcut.app') ||
      host.endsWith('storage.googleapis.com') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('cloudfront.net')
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

function buildPixelcutScenePrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 220);
  return [
    `Luxury jewelry commercial studio background (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Natural contact shadow directly beneath the foreground jewelry piece, warm editorial lighting, zero text or watermarks.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 700);
}

async function resolvePixelcutOutput(
  json: { data?: string; result_url?: string; image_url?: string },
  modelId: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  if (typeof json.data === 'string' && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(json.data)) {
    const match = json.data.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
    return {
      dataUrl: json.data,
      mimeType: match?.[1]?.toLowerCase() || 'image/png',
    };
  }

  const remoteUrl = json.result_url || json.image_url;
  if (!remoteUrl || typeof remoteUrl !== 'string') {
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId,
      statusCode: 502,
      retryable: true,
      message: 'Pixelcut não devolveu imagem nem result_url válida.',
    });
  }

  if (!isAllowedPixelcutUrl(remoteUrl)) {
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId,
      statusCode: 502,
      retryable: true,
      message: 'URL de saída da Pixelcut não pertence a domínio HTTPS autorizado.',
    });
  }

  const imgRes = await fetch(remoteUrl, { signal: AbortSignal.timeout(25000) });
  if (!imgRes.ok) {
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId,
      statusCode: imgRes.status,
      retryable: true,
      message: `Falha ao descarregar imagem gerada pela Pixelcut (HTTP ${imgRes.status}).`,
    });
  }
  const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
  const bytes = Buffer.from(await imgRes.arrayBuffer());
  return {
    dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
    mimeType: contentType,
  };
}

export async function editWithPixelcut(
  req: EditImageRequest,
  mode: 'generate_background' | 'remove_background' = 'generate_background',
): Promise<EditImageResult> {
  const startedAt = Date.now();
  const modelId =
    mode === 'remove_background' ? PIXELCUT_REMOVE_BG_MODEL_ID : PIXELCUT_GENERATE_BG_MODEL_ID;
  assertPixelcutAllowedModel(modelId);

  const apiKey = process.env.PIXELCUT_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId,
      statusCode: 503,
      retryable: true,
      message: 'PIXELCUT_API_KEY não configurada no servidor.',
    });
  }

  const endpoint =
    mode === 'remove_background' ? PIXELCUT_REMOVE_BG_ENDPOINT : PIXELCUT_GENERATE_BG_ENDPOINT;
  const imageDataUri = toDataUrl(req.imageBase64, req.mimeType);
  const body =
    mode === 'remove_background'
      ? {
          image: imageDataUri,
          format: 'png',
          shadow: { enabled: true },
        }
      : {
          image: imageDataUri,
          prompt: buildPixelcutScenePrompt(req),
        };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const rawErr = (await response.text()).slice(0, 260);
    const safeDetail = redactSensitiveErrorMessage(rawErr);
    const isPaymentBlocked =
      response.status === 402 ||
      /payment|credit|billing|insufficient|upgrade|quota\s*exceeded/i.test(safeDetail);
    throw new ProviderExecutionError({
      providerId: 'pixelcut',
      modelId,
      statusCode: isPaymentBlocked ? 402 : response.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: response.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `Pixelcut sem créditos gratuitos disponíveis (HTTP ${response.status}). Bloqueado sem cobrança.`
        : response.status === 403
          ? `Pixelcut recusou acesso (HTTP 403). Acionando fallback gratuito.`
          : `Pixelcut devolveu HTTP ${response.status}: ${safeDetail || 'erro ao editar fundo.'}`,
    });
  }

  const json = (await response.json()) as {
    data?: string;
    result_url?: string;
    image_url?: string;
  };
  const output = await resolvePixelcutOutput(json, modelId);

  return {
    dataUrl: output.dataUrl,
    mimeType: output.mimeType,
    providerId: 'pixelcut',
    modelId,
    durationMs: Date.now() - startedAt,
    note:
      mode === 'remove_background'
        ? `Fundo removido pela Pixelcut com sombra natural e descarga imediata (2 créditos/uso; teto ${PIXELCUT_DAILY_LIMIT}/dia).`
        : `Fundo substituído pela Pixelcut preservando a peça original e guardado em data URL (teto ${PIXELCUT_DAILY_LIMIT}/dia).`,
  };
}

function createPixelcutAdapter(config: {
  modelId: string;
  modelLabel: string;
  mode: 'generate_background' | 'remove_background';
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'pixelcut',
    providerLabel: 'Pixelcut (Edição/Fundo)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `50 créditos gratuitos iniciais (remover fundo 2 créditos, uso comercial permitido); teto interno ${PIXELCUT_DAILY_LIMIT}/dia partilhado na Pixelcut.`,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: PIXELCUT_DAILY_LIMIT,
    dailyScope: PIXELCUT_DAILY_SCOPE,
    finiteCreditsWarning:
      'Créditos finitos (50): health-check não consome créditos; saída transferida de imediato antes de expirar.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isPixelcutConfigured,
    isVerifiedModel: true,
    editImage: (req) => editWithPixelcut(req, config.mode),
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const key = process.env.PIXELCUT_API_KEY?.trim();
      if (!key) {
        return {
          ok: false,
          providerId: 'pixelcut',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'PIXELCUT_API_KEY não configurada no servidor.',
        };
      }
      const looksValidFormat =
        key.length >= 16 && !/\s/.test(key) && !/^your_|example|dummy/i.test(key);
      return {
        ok: looksValidFormat,
        providerId: 'pixelcut',
        modelId: config.modelId,
        configured: true,
        statusCode: looksValidFormat ? 200 : 400,
        durationMs: Date.now() - startedAt,
        message: looksValidFormat
          ? 'PIXELCUT_API_KEY presente e formato validado sem gastar créditos finitos (0 créditos consumidos).'
          : 'PIXELCUT_API_KEY com formato inválido ou espaço em branco.',
      };
    },
  };
}

export const PIXELCUT_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createPixelcutAdapter({
    modelId: PIXELCUT_GENERATE_BG_MODEL_ID,
    modelLabel: 'Pixelcut Generate Background',
    mode: 'generate_background',
    verifiedStatusNote:
      'Endpoint oficial https://api.developer.pixelcut.ai/v1/generate-background (X-API-KEY). Preserva a bijuteria original e transfere imediatamente a imagem resultante.',
  }),
  createPixelcutAdapter({
    modelId: PIXELCUT_REMOVE_BG_MODEL_ID,
    modelLabel: 'Pixelcut Remove Background (2 créditos)',
    mode: 'remove_background',
    verifiedStatusNote:
      'Endpoint oficial https://api.developer.pixelcut.ai/v1/remove-background (X-API-KEY). PNG transparente com sombra natural opcional.',
  }),
];
