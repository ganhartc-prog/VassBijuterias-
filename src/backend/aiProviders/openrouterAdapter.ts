import type { AiProductAnalysis } from '../../types/index.ts';
import {
  buildJewelryAnalysisPrompt,
  buildMarketingCopyPrompt,
  extractJsonObjectFromModelText,
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  sanitizeProductAnalysis,
  sanitizePromptInput,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

export const OPENROUTER_CHAT_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODELS_ENDPOINT = 'https://openrouter.ai/api/v1/models';

export const OPENROUTER_VISION_PRIMARY_MODEL = 'google/gemma-4-31b-it:free';
export const OPENROUTER_VISION_BACKUP_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-26b-a4b-it:free',
] as const;

export const OPENROUTER_TEXT_PRIMARY_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free';
export const OPENROUTER_TEXT_BACKUP_MODELS = [
  'google/gemma-4-31b-it:free',
  'z-ai/glm-5.3:free',
] as const;

export const OPENROUTER_ALLOWED_FREE_MODELS = new Set<string>([
  OPENROUTER_VISION_PRIMARY_MODEL,
  ...OPENROUTER_VISION_BACKUP_MODELS,
  OPENROUTER_TEXT_PRIMARY_MODEL,
  ...OPENROUTER_TEXT_BACKUP_MODELS,
]);

export const OPENROUTER_DAILY_LIMIT = 50;
export const OPENROUTER_DAILY_SCOPE = 'openrouter:all';

/**
 * Bloqueia estritamente qualquer modelo pago ou o router genérico (openrouter/auto / openrouter/free).
 * Aceita apenas IDs concretos terminados em :free presentes na allowlist explícita.
 */
export function assertOpenRouterAllowedFreeModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (
    !trimmed.endsWith(':free') ||
    trimmed === 'openrouter/auto' ||
    trimmed === 'openrouter/free' ||
    !OPENROUTER_ALLOWED_FREE_MODELS.has(trimmed)
  ) {
    throw new ProviderExecutionError({
      providerId: 'openrouter',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo OpenRouter "${trimmed}" rejeitado: apenas slugs concretos :free da allowlist são permitidos (proibido openrouter/auto e modelos pagos).`,
    });
  }
  return trimmed;
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

function getOpenRouterApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new ProviderExecutionError({
      providerId: 'openrouter',
      modelId: OPENROUTER_TEXT_PRIMARY_MODEL,
      statusCode: 503,
      retryable: true,
      message: 'OPENROUTER_API_KEY não configurada no servidor.',
    });
  }
  return key;
}

async function callOpenRouterSingleFreeModel(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const safeModel = assertOpenRouterAllowedFreeModel(params.modelId);
  const apiKey = getOpenRouterApiKey();

  const res = await fetch(OPENROUTER_CHAT_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://vassbijuterias.workers.dev',
      'X-Title': 'VASS-ACESSORIOS Marketing Studio',
    },
    body: JSON.stringify({
      model: safeModel,
      messages: params.messages,
      temperature: 0.3,
      max_tokens: params.maxTokens ?? 900,
    }),
    signal: AbortSignal.timeout(params.timeoutMs ?? 35000),
  });

  if (!res.ok) {
    const detail = redactSensitiveErrorMessage((await res.text()).slice(0, 240));
    throw new ProviderExecutionError({
      providerId: 'openrouter',
      modelId: safeModel,
      statusCode: res.status,
      paymentRequired: res.status === 402 || /insufficient|credits|payment/i.test(detail),
      rateLimited: res.status === 429,
      message: `OpenRouter (${safeModel}) devolveu HTTP ${res.status}: ${detail || 'erro OpenRouter.'}`,
    });
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const rawContent = data.choices?.[0]?.message?.content;
  const text = Array.isArray(rawContent)
    ? rawContent.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
    : typeof rawContent === 'string'
      ? rawContent
      : '';

  if (!text.trim()) {
    throw new ProviderExecutionError({
      providerId: 'openrouter',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `OpenRouter (${safeModel}) devolveu resposta vazia.`,
    });
  }
  return text.trim();
}

export async function analyzeJewelryWithOpenRouter(params: {
  imageBase64: string;
  mimeType: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const startedAt = Date.now();
  const prompt = buildJewelryAnalysisPrompt(params);
  const candidates = [OPENROUTER_VISION_PRIMARY_MODEL, ...OPENROUTER_VISION_BACKUP_MODELS];

  let lastErr: unknown;
  for (const candidateModel of candidates) {
    try {
      const rawText = await callOpenRouterSingleFreeModel({
        modelId: candidateModel,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${params.mimeType};base64,${params.imageBase64}`,
                },
              },
              { type: 'text', text: prompt },
            ],
          },
        ],
        maxTokens: 1000,
        timeoutMs: 38000,
      });
      const obj = extractJsonObjectFromModelText(rawText);
      const sanitized = sanitizeProductAnalysis(obj, {
        providerId: 'openrouter',
        modelId: candidateModel,
      });
      if (!sanitized) {
        throw new ProviderExecutionError({
          providerId: 'openrouter',
          modelId: candidateModel,
          statusCode: 502,
          retryable: true,
          message: `OpenRouter (${candidateModel}) não devolveu análise estruturada.`,
        });
      }
      return { analysis: sanitized, durationMs: Date.now() - startedAt };
    } catch (err) {
      lastErr = err;
      if (err instanceof ProviderExecutionError && !err.retryable) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new ProviderExecutionError({
        providerId: 'openrouter',
        modelId: OPENROUTER_VISION_PRIMARY_MODEL,
        statusCode: 502,
        retryable: true,
        message: 'Nenhum modelo :free de visão no OpenRouter respondeu com sucesso.',
      });
}

export async function generateMarketingCopyWithOpenRouter(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string; modelUsed: string }> {
  const { prompt } = buildMarketingCopyPrompt(params);
  const candidates = [OPENROUTER_TEXT_PRIMARY_MODEL, ...OPENROUTER_TEXT_BACKUP_MODELS];

  let lastErr: unknown;
  for (const candidateModel of candidates) {
    try {
      const rawText = await callOpenRouterSingleFreeModel({
        modelId: candidateModel,
        messages: [{ role: 'user', content: prompt }],
        maxTokens: 500,
        timeoutMs: 30000,
      });
      const obj = extractJsonObjectFromModelText(rawText);
      const headline = sanitizePromptInput(obj.headline, 80);
      const caption = sanitizePromptInput(obj.caption, 320);
      const cta = sanitizePromptInput(obj.cta, 45) || 'Encomendar via WhatsApp';
      if (!headline || !caption) {
        throw new ProviderExecutionError({
          providerId: 'openrouter',
          modelId: candidateModel,
          statusCode: 502,
          retryable: true,
          message: `OpenRouter (${candidateModel}) devolveu copy incompleta.`,
        });
      }
      return { headline, caption, cta, modelUsed: candidateModel };
    } catch (err) {
      lastErr = err;
      if (err instanceof ProviderExecutionError && !err.retryable) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new ProviderExecutionError({
        providerId: 'openrouter',
        modelId: OPENROUTER_TEXT_PRIMARY_MODEL,
        statusCode: 502,
        retryable: true,
        message: 'Nenhum modelo :free de texto no OpenRouter respondeu com sucesso.',
      });
}

function createOpenRouterAdapter(config: {
  modelId: typeof OPENROUTER_VISION_PRIMARY_MODEL | typeof OPENROUTER_TEXT_PRIMARY_MODEL;
  modelLabel: string;
  modality: 'vision' | 'text';
  supportsImageInput: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'openrouter',
    providerLabel: 'OpenRouter (:free)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: config.modality,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `Apenas IDs concretos :free (proibido openrouter/auto); teto interno ${OPENROUTER_DAILY_LIMIT}/dia no conjunto OpenRouter.`,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: OPENROUTER_DAILY_LIMIT,
    dailyScope: OPENROUTER_DAILY_SCOPE,
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isOpenRouterConfigured,
    isVerifiedModel: true,
    async editImage(): Promise<EditImageResult> {
      throw new Error(`OpenRouter (${config.modelId}) não edita imagens; executa ${config.modality}.`);
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.OPENROUTER_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'openrouter',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'OPENROUTER_API_KEY não configurada (registo pendente por rede).',
        };
      }
      try {
        const res = await fetch(OPENROUTER_MODELS_ENDPOINT, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'openrouter',
            modelId: config.modelId,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `OpenRouter devolveu HTTP ${res.status} ao consultar /models.`,
          };
        }
        return {
          ok: true,
          providerId: 'openrouter',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: `Chave OpenRouter válida (0 tokens gastos; apenas IDs concretos :free ativos).`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'openrouter',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const OPENROUTER_ADAPTERS: ImageProviderAdapter[] = [
  createOpenRouterAdapter({
    modelId: OPENROUTER_VISION_PRIMARY_MODEL,
    modelLabel: 'Gemma 4 31B :free (Visão OpenRouter)',
    modality: 'vision',
    supportsImageInput: true,
    verifiedStatusNote:
      'Allowlist :free (google/gemma-4-31b-it:free + fallback nvidia/nemotron-3.5-super-vl:free e google/gemma-4-26b-a4b-it:free).',
  }),
  createOpenRouterAdapter({
    modelId: OPENROUTER_TEXT_PRIMARY_MODEL,
    modelLabel: 'Nemotron 3 Ultra 550B :free (Copy OpenRouter)',
    modality: 'text',
    supportsImageInput: false,
    verifiedStatusNote:
      'Allowlist :free (nvidia/nemotron-3-ultra-550b-a55b:free + fallback google/gemma-4-31b-it:free e z-ai/glm-5.3:free).',
  }),
];
