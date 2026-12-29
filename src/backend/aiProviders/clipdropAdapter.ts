import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const CLIPDROP_MODEL_ID = 'clipdrop/replace-background-v1';
export const CLIPDROP_REPLACE_BG_ENDPOINT = 'https://clipdrop-api.co/replace-background/v1';
export const CLIPDROP_DAILY_LIMIT = 5;

export function isClipdropConfigured(): boolean {
  return Boolean(process.env.CLIPDROP_API_KEY?.trim());
}

function buildClipdropPrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 240);
  return [
    `Luxury commercial jewelry studio tabletop (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Soft realistic contact shadow beneath the foreground piece, zero baked-in text.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 750);
}

export async function editWithClipdrop(req: EditImageRequest): Promise<EditImageResult> {
  const startedAt = Date.now();
  const apiKey = process.env.CLIPDROP_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'clipdrop',
      modelId: CLIPDROP_MODEL_ID,
      statusCode: 503,
      retryable: true,
      message: 'CLIPDROP_API_KEY não configurada no servidor.',
    });
  }

  const cleanBase64 = req.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
  const imgBytes = new Uint8Array(Buffer.from(cleanBase64, 'base64'));
  const ext =
    req.mimeType === 'image/jpeg' ? 'jpg' : req.mimeType === 'image/webp' ? 'webp' : 'png';

  const form = new FormData();
  form.append('image_file', new Blob([imgBytes], { type: req.mimeType }), `piece.${ext}`);
  form.append('prompt', buildClipdropPrompt(req));

  const response = await fetch(CLIPDROP_REPLACE_BG_ENDPOINT, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      Accept: 'image/png',
    },
    body: form,
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const rawErr = (await response.text()).slice(0, 260);
    const safeDetail = redactSensitiveErrorMessage(rawErr);
    const paymentRequired =
      response.status === 402 || /credit|payment|billing|quota|insufficient/i.test(safeDetail);
    throw new ProviderExecutionError({
      providerId: 'clipdrop',
      modelId: CLIPDROP_MODEL_ID,
      statusCode: paymentRequired ? 402 : response.status,
      paymentRequired,
      rateLimited: response.status === 429,
      retryable: true,
      message: paymentRequired
        ? `Clipdrop sem créditos gratuitos restantes (HTTP ${response.status}). Fallback acionado sem cobrança.`
        : `Clipdrop devolveu HTTP ${response.status}: ${safeDetail || 'erro ao substituir fundo.'}`,
    });
  }

  const outMime = (response.headers.get('content-type') || 'image/png').split(';')[0];
  const outBytes = Buffer.from(await response.arrayBuffer());
  if (!outBytes.length) {
    throw new ProviderExecutionError({
      providerId: 'clipdrop',
      modelId: CLIPDROP_MODEL_ID,
      statusCode: 502,
      retryable: true,
      message: 'Clipdrop devolveu resposta de imagem vazia.',
    });
  }

  return {
    dataUrl: `data:${outMime};base64,${outBytes.toString('base64')}`,
    mimeType: outMime,
    providerId: 'clipdrop',
    modelId: CLIPDROP_MODEL_ID,
    durationMs: Date.now() - startedAt,
    note: `Fundo substituído via Clipdrop Replace Background (teto diário ${CLIPDROP_DAILY_LIMIT}/dia; créditos finitos preservados).`,
  };
}

export const CLIPDROP_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'clipdrop',
    providerLabel: 'Clipdrop (Replace Background)',
    modelId: CLIPDROP_MODEL_ID,
    modelLabel: 'Clipdrop Replace Background v1',
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `~100 créditos gratuitos iniciais finitos (sem auto-top-up); teto interno rigoroso de ${CLIPDROP_DAILY_LIMIT}/dia.`,
    verifiedStatusNote:
      'Preserva o objeto em primeiro plano e substitui o fundo via multipart x-api-key. Ligará automaticamente assim que CLIPDROP_API_KEY for adicionada ao Worker.',
    dailyLimit: CLIPDROP_DAILY_LIMIT,
    dailyScope: `clipdrop:${CLIPDROP_MODEL_ID}`,
    finiteCreditsWarning:
      'Créditos finitos (~100): health-check nunca consome créditos; teto de 5 chamadas/dia.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isClipdropConfigured,
    isVerifiedModel: true,
    editImage: editWithClipdrop,
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.CLIPDROP_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'clipdrop',
          modelId: CLIPDROP_MODEL_ID,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'CLIPDROP_API_KEY não configurada (pendente verificação de email).',
        };
      }
      const looksValidFormat = apiKey.length >= 16 && !/\s/.test(apiKey) && !/^your_|example|dummy/i.test(apiKey);
      return {
        ok: looksValidFormat,
        providerId: 'clipdrop',
        modelId: CLIPDROP_MODEL_ID,
        configured: true,
        statusCode: looksValidFormat ? 200 : 400,
        durationMs: Date.now() - startedAt,
        message: looksValidFormat
          ? 'CLIPDROP_API_KEY presente e validada localmente sem gastar créditos finitos (0 créditos consumidos).'
          : 'CLIPDROP_API_KEY com formato inválido ou espaço em branco.',
      };
    },
  },
];
