import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const POLLINATIONS_KONTEXT_MODEL = 'black-forest-labs/flux.1-kontext-pro';
export const POLLINATIONS_KLEIN_MODEL = 'black-forest-labs/flux.2-klein-4b';
export const POLLINATIONS_SCHNELL_MODEL = 'black-forest-labs/flux.1-schnell';

export const POLLINATIONS_EDITS_ENDPOINT = 'https://gen.pollinations.ai/v1/images/edits';
export const POLLINATIONS_ACCOUNT_KEY_ENDPOINT = 'https://gen.pollinations.ai/account/key';

export const POLLINATIONS_DAILY_LIMIT = 20;
export const POLLINATIONS_DAILY_SCOPE = 'pollinations:all';

export const POLLINATIONS_ALLOWED_FREE_MODELS = new Set<string>([
  POLLINATIONS_KONTEXT_MODEL,
  POLLINATIONS_KLEIN_MODEL,
  POLLINATIONS_SCHNELL_MODEL,
]);

export const POLLINATIONS_ALLOWED_EDIT_MODELS = new Set<string>([
  POLLINATIONS_KONTEXT_MODEL,
  POLLINATIONS_KLEIN_MODEL,
]);

export function assertPollinationsAllowedModel(
  modelId: string,
  requireImageEdit = false,
): string {
  const trimmed = modelId.trim();
  if (!POLLINATIONS_ALLOWED_FREE_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'pollinations',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Pollinations "${trimmed}" rejeitado: apenas modelos Quest gratuitos (paid_only=false) da allowlist são permitidos.`,
    });
  }
  if (requireImageEdit && !POLLINATIONS_ALLOWED_EDIT_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'pollinations',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Pollinations "${trimmed}" suporta apenas txt2img (não aceita imagem de referência para edição).`,
    });
  }
  return trimmed;
}

export function isPollinationsConfigured(): boolean {
  return Boolean(process.env.POLLINATIONS_API_KEY?.trim());
}

export function isAllowedPollinationsUrl(rawUrl: string): boolean {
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
      host.endsWith('pollinations.ai') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('cloudflarestorage.com') ||
      host.endsWith('storage.googleapis.com')
    );
  } catch {
    return false;
  }
}

function stripBase64Prefix(value: string): string {
  return value.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
}

function aspectRatioToSize(aspectRatio?: EditImageRequest['aspectRatio']): string {
  switch (aspectRatio) {
    case '9:16':
      return '720x1280';
    case '16:9':
      return '1280x720';
    case '4:5':
      return '896x1120';
    case '1:1':
    default:
      return '1024x1024';
  }
}

function buildPollinationsEditPrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 220);
  return [
    'Keep the exact jewelry product from the reference image unchanged (same shape, stones, metal color, texture, clasp, proportions and angle).',
    `Replace only the background with a luxury jewelry studio setting (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Natural contact shadow directly beneath the piece, soft editorial lighting, no text, no watermark, no extra jewelry.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 750);
}

export async function editWithPollinations(
  req: EditImageRequest,
  modelId: string = POLLINATIONS_KONTEXT_MODEL,
): Promise<EditImageResult> {
  const startedAt = Date.now();
  const safeModel = assertPollinationsAllowedModel(modelId, true);

  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderExecutionError({
      providerId: 'pollinations',
      modelId: safeModel,
      statusCode: 503,
      retryable: true,
      message: 'POLLINATIONS_API_KEY não configurada no servidor.',
    });
  }

  const rawBase64 = stripBase64Prefix(req.imageBase64);
  const imgBytes = Buffer.from(rawBase64, 'base64');
  const safeMime = req.mimeType && req.mimeType.startsWith('image/') ? req.mimeType : 'image/jpeg';
  const ext = safeMime.includes('png') ? 'png' : safeMime.includes('webp') ? 'webp' : 'jpg';

  const form = new FormData();
  form.append('image', new Blob([imgBytes], { type: safeMime }), `reference.${ext}`);
  form.append('model', safeModel);
  form.append('prompt', buildPollinationsEditPrompt(req));
  form.append('size', aspectRatioToSize(req.aspectRatio));
  form.append('response_format', 'b64_json');

  const response = await fetch(POLLINATIONS_EDITS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(55000),
  });

  if (!response.ok) {
    const rawErr = (await response.text()).slice(0, 260);
    const safeDetail = redactSensitiveErrorMessage(rawErr);
    const isPaymentBlocked =
      response.status === 402 ||
      /payment|insufficient\s*(?:pollen|balance|funds|credits)|budget|paid.?only/i.test(safeDetail);
    throw new ProviderExecutionError({
      providerId: 'pollinations',
      modelId: safeModel,
      statusCode: isPaymentBlocked ? 402 : response.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: response.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `Pollinations (${safeModel}) sem saldo Quest gratuito disponível (HTTP ${response.status}). Bloqueado sem cobrança.`
        : response.status === 403
          ? `Pollinations (${safeModel}) recusou acesso (HTTP 403). Acionando fallback gratuito.`
          : `Pollinations (${safeModel}) devolveu HTTP ${response.status}: ${safeDetail || 'erro ao editar imagem.'}`,
    });
  }

  const json = (await response.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  };
  const first = json.data?.[0];

  if (first?.b64_json && typeof first.b64_json === 'string') {
    const cleanB64 = stripBase64Prefix(first.b64_json);
    return {
      dataUrl: `data:image/png;base64,${cleanB64}`,
      mimeType: 'image/png',
      providerId: 'pollinations',
      modelId: safeModel,
      durationMs: Date.now() - startedAt,
      note: `Imagem editada pela Pollinations (${safeModel}) via referência visual (teto ${POLLINATIONS_DAILY_LIMIT}/dia).`,
    };
  }

  if (first?.url && typeof first.url === 'string') {
    if (!isAllowedPollinationsUrl(first.url)) {
      throw new ProviderExecutionError({
        providerId: 'pollinations',
        modelId: safeModel,
        statusCode: 502,
        retryable: true,
        message: 'URL de saída da Pollinations não pertence a domínio HTTPS autorizado.',
      });
    }
    const imgRes = await fetch(first.url, { signal: AbortSignal.timeout(25000) });
    if (!imgRes.ok) {
      throw new ProviderExecutionError({
        providerId: 'pollinations',
        modelId: safeModel,
        statusCode: imgRes.status,
        retryable: true,
        message: `Falha ao transferir imagem da Pollinations (HTTP ${imgRes.status}).`,
      });
    }
    const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
    const bytes = Buffer.from(await imgRes.arrayBuffer());
    return {
      dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
      mimeType: contentType,
      providerId: 'pollinations',
      modelId: safeModel,
      durationMs: Date.now() - startedAt,
      note: `Imagem editada pela Pollinations (${safeModel}) e descarregada de imediato em data URL (teto ${POLLINATIONS_DAILY_LIMIT}/dia).`,
    };
  }

  throw new ProviderExecutionError({
    providerId: 'pollinations',
    modelId: safeModel,
    statusCode: 502,
    retryable: true,
    message: `Pollinations (${safeModel}) devolveu resposta sem imagem (b64_json/url ausentes).`,
  });
}

function createPollinationsAdapter(config: {
  modelId: string;
  modelLabel: string;
  supportsImageInput: boolean;
  supportsImageEditing: boolean;
  pricingNote: string;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'pollinations',
    providerLabel: 'Pollinations (Quest)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: 'image_edit',
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: config.supportsImageEditing,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: config.pricingNote,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: POLLINATIONS_DAILY_LIMIT,
    dailyScope: POLLINATIONS_DAILY_SCOPE,
    finiteCreditsWarning:
      'Orçamento Quest finito ($1 teto, $0,25 reclamado): modelos paid_only=true proibidos; health-check via /account/key sem gastar pollen.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isPollinationsConfigured,
    isVerifiedModel: true,
    editImage: config.supportsImageEditing
      ? (req) => editWithPollinations(req, config.modelId)
      : async () => {
          throw new ProviderExecutionError({
            providerId: 'pollinations',
            modelId: config.modelId,
            statusCode: 400,
            retryable: false,
            message: `${config.modelId} suporta apenas txt2img (sem imagem de referência).`,
          });
        },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'pollinations',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'POLLINATIONS_API_KEY não configurada no servidor.',
        };
      }
      try {
        const res = await fetch(POLLINATIONS_ACCOUNT_KEY_ENDPOINT, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'pollinations',
            modelId: config.modelId,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `Pollinations /account/key devolveu HTTP ${res.status} (0 créditos gastos).`,
          };
        }
        return {
          ok: true,
          providerId: 'pollinations',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: `Chave Pollinations válida via /account/key (0 créditos consumidos; apenas modelos paid_only=false permitidos).`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'pollinations',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const POLLINATIONS_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createPollinationsAdapter({
    modelId: POLLINATIONS_KONTEXT_MODEL,
    modelLabel: 'FLUX.1 Kontext Pro ($0.03 Quest)',
    supportsImageInput: true,
    supportsImageEditing: true,
    pricingNote: `Saldo Quest $0,25 ($1 orçamento); ~$0.03/edição (paid_only=false). Teto interno ${POLLINATIONS_DAILY_LIMIT}/dia partilhado.`,
    verifiedStatusNote:
      'Catálogo gen.pollinations.ai confirmado (paid_only: false). Suporta /v1/images/edits com imagem de referência.',
  }),
  createPollinationsAdapter({
    modelId: POLLINATIONS_KLEIN_MODEL,
    modelLabel: 'FLUX.2 Klein 4B ($0.005 Quest)',
    supportsImageInput: true,
    supportsImageEditing: true,
    pricingNote: `Saldo Quest $0,25 ($1 orçamento); ~$0.005/edição (paid_only=false). Teto interno ${POLLINATIONS_DAILY_LIMIT}/dia partilhado.`,
    verifiedStatusNote:
      'Catálogo gen.pollinations.ai confirmado (paid_only: false). Alternativa económica para /v1/images/edits.',
  }),
  createPollinationsAdapter({
    modelId: POLLINATIONS_SCHNELL_MODEL,
    modelLabel: 'FLUX.1 Schnell ($0.002 — só txt2img)',
    supportsImageInput: false,
    supportsImageEditing: false,
    pricingNote: `Apenas txt2img (sem imagem de referência); ~$0.002/geração (paid_only=false). Excluído da cadeia automática de edição.`,
    verifiedStatusNote:
      'Catálogo gen.pollinations.ai confirmado (paid_only: false, input_modalities: ["text"]). Não usado para preservar fotos reais.',
  }),
];
