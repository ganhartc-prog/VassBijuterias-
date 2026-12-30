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

export const REQUESTY_CHAT_ENDPOINT = 'https://router.requesty.ai/v1/chat/completions';
export const REQUESTY_MODELS_ENDPOINT = 'https://router.requesty.ai/v1/models';

export const REQUESTY_VISION_MODEL = 'google/gemma-4-31b-it';
export const REQUESTY_TEXT_MODEL = 'google/gemma-4-31b-it';

export const REQUESTY_DAILY_LIMIT = 100;
export const REQUESTY_DAILY_SCOPE = `requesty:${REQUESTY_VISION_MODEL}`;

export const REQUESTY_ALLOWED_MODELS = new Set<string>([REQUESTY_VISION_MODEL]);

export function assertRequestyAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!REQUESTY_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Requesty "${trimmed}" fora da allowlist gratuita permitida.`,
    });
  }
  return trimmed;
}

export function isRequestyConfigured(): boolean {
  return Boolean(process.env.REQUESTY_API_KEY?.trim());
}

function getRequestyApiKey(): string {
  const key = process.env.REQUESTY_API_KEY?.trim();
  if (!key) {
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: REQUESTY_VISION_MODEL,
      statusCode: 503,
      retryable: true,
      message: 'REQUESTY_API_KEY em falta (registo bloqueado por Turnstile).',
    });
  }
  return key;
}

async function callRequestyChat(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens: number;
  timeoutMs: number;
}): Promise<string> {
  const safeModel = assertRequestyAllowedModel(params.modelId);
  const apiKey = getRequestyApiKey();

  const res = await fetch(REQUESTY_CHAT_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: safeModel,
      messages: params.messages,
      temperature: 0.3,
      max_tokens: params.maxTokens,
    }),
    signal: AbortSignal.timeout(params.timeoutMs),
  });

  if (!res.ok) {
    const detail = redactSensitiveErrorMessage((await res.text()).slice(0, 240));
    const isPaymentBlocked =
      res.status === 402 || /payment|credit|billing|insufficient/i.test(detail);
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: safeModel,
      statusCode: isPaymentBlocked ? 402 : res.status,
      paymentRequired: isPaymentBlocked,
      rateLimited: res.status === 429,
      retryable: true,
      message: isPaymentBlocked
        ? `Requesty (${safeModel}) sem créditos gratuitos (HTTP ${res.status}). Bloqueado sem cobrança.`
        : `Requesty (${safeModel}) devolveu HTTP ${res.status}: ${detail || 'erro Requesty.'}`,
    });
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const rawContent = data.choices?.[0]?.message?.content;
  const text = Array.isArray(rawContent)
    ? rawContent.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
    : typeof rawContent === 'string'
      ? rawContent
      : '';

  if (!text.trim()) {
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `Requesty (${safeModel}) devolveu resposta vazia.`,
    });
  }
  return text.trim();
}

export async function analyzeJewelryWithRequesty(params: {
  imageBase64: string;
  mimeType: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const startedAt = Date.now();
  const prompt = buildJewelryAnalysisPrompt(params);
  const rawText = await callRequestyChat({
    modelId: REQUESTY_VISION_MODEL,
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
    providerId: 'requesty',
    modelId: REQUESTY_VISION_MODEL,
  });
  if (!sanitized) {
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: REQUESTY_VISION_MODEL,
      statusCode: 502,
      retryable: true,
      message: `Requesty (${REQUESTY_VISION_MODEL}) não devolveu análise estruturada.`,
    });
  }
  return { analysis: sanitized, durationMs: Date.now() - startedAt };
}

export async function generateMarketingCopyWithRequesty(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string; modelUsed: string }> {
  const { prompt } = buildMarketingCopyPrompt(params);
  const rawText = await callRequestyChat({
    modelId: REQUESTY_TEXT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 600,
    timeoutMs: 30000,
  });

  const obj = extractJsonObjectFromModelText(rawText);
  const headline = sanitizePromptInput(obj.headline, 80);
  const caption = sanitizePromptInput(obj.caption, 320);
  const cta = sanitizePromptInput(obj.cta, 45) || 'Encomendar via WhatsApp';
  if (!headline || !caption) {
    throw new ProviderExecutionError({
      providerId: 'requesty',
      modelId: REQUESTY_TEXT_MODEL,
      statusCode: 502,
      retryable: true,
      message: `Requesty (${REQUESTY_TEXT_MODEL}) devolveu copy incompleta.`,
    });
  }
  return { headline, caption, cta, modelUsed: REQUESTY_TEXT_MODEL };
}

export const REQUESTY_ADAPTERS: ImageProviderAdapter[] = [
  {
    providerId: 'requesty',
    providerLabel: 'Requesty (Gemma 4 31B)',
    modelId: REQUESTY_VISION_MODEL,
    modelLabel: 'Gemma 4 31B IT (Visão & Copy PT)',
    modality: 'vision_and_text',
    supportsImageInput: true,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `Free tier (200/dia, 20 RPM); teto interno rigoroso de ${REQUESTY_DAILY_LIMIT}/dia.`,
    verifiedStatusNote:
      'Suporte pronto via https://router.requesty.ai/v1 (OpenAI-compatível). Atualmente em espera: REQUESTY_API_KEY em falta (registo bloqueado por Turnstile).',
    dailyLimit: REQUESTY_DAILY_LIMIT,
    dailyScope: REQUESTY_DAILY_SCOPE,
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isRequestyConfigured,
    isVerifiedModel: true,
    async editImage(): Promise<EditImageResult> {
      throw new Error('Requesty (google/gemma-4-31b-it) não edita imagens; executa visão e copy PT.');
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.REQUESTY_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'requesty',
          modelId: REQUESTY_VISION_MODEL,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'REQUESTY_API_KEY em falta (registo bloqueado por Turnstile).',
        };
      }
      try {
        const res = await fetch(REQUESTY_MODELS_ENDPOINT, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'requesty',
            modelId: REQUESTY_VISION_MODEL,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `Requesty /v1/models devolveu HTTP ${res.status} (0 tokens gastos).`,
          };
        }
        return {
          ok: true,
          providerId: 'requesty',
          modelId: REQUESTY_VISION_MODEL,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: 'Chave Requesty válida via /v1/models (0 tokens gastos).',
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'requesty',
          modelId: REQUESTY_VISION_MODEL,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  },
];
