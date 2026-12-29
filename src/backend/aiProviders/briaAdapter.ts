import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizePromptInput,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const BRIA_MODEL_ID = 'bria/replace-background-v2';
export const BRIA_REPLACE_BG_ENDPOINT =
  'https://engine.prod.bria-api.com/v2/image/edit/replace_background';
export const BRIA_DAILY_LIMIT = 5;

export function isBriaConfigured(): boolean {
  return Boolean(process.env.BRIA_API_TOKEN?.trim());
}

export function stripDataUrlPrefixToRawBase64(value: string): string {
  return value.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
}

export function isAllowedBriaUrl(rawUrl: string): boolean {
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
      host.endsWith('bria-api.com') ||
      host.endsWith('bria.ai') ||
      host.endsWith('cloudfront.net') ||
      host.endsWith('amazonaws.com') ||
      host.endsWith('storage.googleapis.com')
    );
  } catch {
    return false;
  }
}

function buildBriaBackgroundPrompt(req: EditImageRequest): string {
  const cleanScene = sanitizePromptInput(req.sceneName, 60) || 'Champagne Studio';
  const cleanHint = sanitizePromptInput(req.sceneHint, 220);
  const cleanDir = sanitizePromptInput(req.artisticDirection, 240);
  return [
    `Luxury jewelry commercial tabletop setting (${cleanScene}): ${cleanHint}.`,
    cleanDir,
    'Natural contact shadow directly beneath the foreground jewelry piece, warm editorial lighting, zero text or watermarks.',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 750);
}

async function fetchBriaOutputImage(imageUrl: string): Promise<{ dataUrl: string; mimeType: string }> {
  if (!isAllowedBriaUrl(imageUrl)) {
    throw new ProviderExecutionError({
      providerId: 'bria',
      modelId: BRIA_MODEL_ID,
      statusCode: 502,
      retryable: true,
      message: 'URL de saída da Bria não pertence a domínio HTTPS autorizado.',
    });
  }
  const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(25000) });
  if (!imgRes.ok) {
    throw new ProviderExecutionError({
      providerId: 'bria',
      modelId: BRIA_MODEL_ID,
      statusCode: imgRes.status,
      retryable: true,
      message: `Falha ao transferir resultado da Bria (HTTP ${imgRes.status}).`,
    });
  }
  const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0];
  const bytes = Buffer.from(await imgRes.arrayBuffer());
  return {
    dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
    mimeType: contentType,
  };
}

export async function editWithBria(
  req: EditImageRequest,
  options?: { pollTimeoutMs?: number },
): Promise<EditImageResult> {
  const startedAt = Date.now();
  const apiToken = process.env.BRIA_API_TOKEN?.trim();
  if (!apiToken) {
    throw new ProviderExecutionError({
      providerId: 'bria',
      modelId: BRIA_MODEL_ID,
      statusCode: 503,
      retryable: true,
      message: 'BRIA_API_TOKEN não configurada no servidor.',
    });
  }

  const rawBase64 = stripDataUrlPrefixToRawBase64(req.imageBase64);
  const prompt = buildBriaBackgroundPrompt(req);

  const response = await fetch(BRIA_REPLACE_BG_ENDPOINT, {
    method: 'POST',
    headers: {
      api_token: apiToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image: rawBase64,
      prompt,
      sync: true,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const rawErr = (await response.text()).slice(0, 260);
    const safeDetail = redactSensitiveErrorMessage(rawErr);
    const isPaymentBlocked =
      response.status === 402 ||
      /payment|credit|billing|top.?up|upgrade|subscribe|insufficient/i.test(safeDetail);
    throw new ProviderExecutionError({
      providerId: 'bria',
      modelId: BRIA_MODEL_ID,
      statusCode: isPaymentBlocked ? 402 : response.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: response.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `Bria indisponível — conta exige método de pagamento ou sem créditos gratuitos (HTTP ${response.status}). Bloqueado sem cobrança.`
        : `Bria devolveu HTTP ${response.status}: ${safeDetail || 'erro ao substituir fundo.'}`,
    });
  }

  const json = (await response.json()) as {
    result?: { image_url?: string };
    image_url?: string;
    status?: string;
    status_url?: string;
  };

  let finalImageUrl = json.result?.image_url || json.image_url;

  if (!finalImageUrl && json.status_url) {
    if (!isAllowedBriaUrl(json.status_url)) {
      throw new ProviderExecutionError({
        providerId: 'bria',
        modelId: BRIA_MODEL_ID,
        statusCode: 502,
        retryable: true,
        message: 'status_url da Bria rejeitado pela verificação de segurança HTTPS.',
      });
    }
    const deadline = Date.now() + (options?.pollTimeoutMs ?? 20000);
    while (Date.now() < deadline && !finalImageUrl) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const statusRes = await fetch(json.status_url, {
        headers: { api_token: apiToken },
        signal: AbortSignal.timeout(10000),
      });
      if (!statusRes.ok) {
        if (statusRes.status === 402 || statusRes.status === 429) {
          throw new ProviderExecutionError({
            providerId: 'bria',
            modelId: BRIA_MODEL_ID,
            statusCode: statusRes.status,
            paymentRequired: statusRes.status === 402,
            rateLimited: statusRes.status === 429,
            retryable: true,
            message: `Bria polling devolveu HTTP ${statusRes.status}.`,
          });
        }
        continue;
      }
      const statusJson = (await statusRes.json()) as {
        status?: string;
        result?: { image_url?: string };
      };
      if (statusJson.result?.image_url) {
        finalImageUrl = statusJson.result.image_url;
        break;
      }
      if (statusJson.status === 'ERROR' || statusJson.status === 'FAILED') {
        throw new ProviderExecutionError({
          providerId: 'bria',
          modelId: BRIA_MODEL_ID,
          statusCode: 502,
          retryable: true,
          message: 'A tarefa Bria terminou em erro sem devolver imagem.',
        });
      }
    }
  }

  if (!finalImageUrl) {
    throw new ProviderExecutionError({
      providerId: 'bria',
      modelId: BRIA_MODEL_ID,
      statusCode: 504,
      retryable: true,
      message: 'Bria não devolveu image_url dentro do tempo limite.',
    });
  }

  const fetched = await fetchBriaOutputImage(finalImageUrl);
  return {
    dataUrl: fetched.dataUrl,
    mimeType: fetched.mimeType,
    providerId: 'bria',
    modelId: BRIA_MODEL_ID,
    durationMs: Date.now() - startedAt,
    note: `Fundo substituído pela Bria v2 (preservação da bijuteria em primeiro plano; teto diário ${BRIA_DAILY_LIMIT}/dia).`,
  };
}

export const BRIA_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'bria',
    providerLabel: 'Bria (Replace Background v2)',
    modelId: BRIA_MODEL_ID,
    modelLabel: 'Bria v2 Replace Background (Trial)',
    modality: 'image_edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `Trial finito (~100 créditos); teto interno rigoroso de ${BRIA_DAILY_LIMIT}/dia. Se devolver 402/pagamento exigido, é tratado como indisponível sem cobrar.`,
    verifiedStatusNote:
      'Preserva o objeto em primeiro plano e gera apenas o fundo via Bria v2 (raw base64). Atualmente a conta Bria bloqueia chamadas sem método de pagamento (HTTP 402 ativa fallback automático).',
    dailyLimit: BRIA_DAILY_LIMIT,
    dailyScope: `bria:${BRIA_MODEL_ID}`,
    finiteCreditsWarning:
      'Créditos finitos (~100): nunca gastar em health-checks; teto de 5 chamadas/dia.',
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isBriaConfigured,
    isVerifiedModel: true,
    editImage: editWithBria,
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const token = process.env.BRIA_API_TOKEN?.trim();
      if (!token) {
        return {
          ok: false,
          providerId: 'bria',
          modelId: BRIA_MODEL_ID,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'BRIA_API_TOKEN não configurada no servidor.',
        };
      }
      const looksValidFormat = token.length >= 16 && !/\s/.test(token) && !/^your_|example|dummy/i.test(token);
      return {
        ok: looksValidFormat,
        providerId: 'bria',
        modelId: BRIA_MODEL_ID,
        configured: true,
        statusCode: looksValidFormat ? 200 : 400,
        durationMs: Date.now() - startedAt,
        message: looksValidFormat
          ? 'BRIA_API_TOKEN presente e formato validado sem gastar créditos finitos (0 créditos consumidos). Nota: se a conta Bria exigir método de pagamento ($7) em geração real, HTTP 402 aciona fallback gratuito.'
          : 'BRIA_API_TOKEN com formato inválido ou espaço em branco.',
      };
    },
  },
];
