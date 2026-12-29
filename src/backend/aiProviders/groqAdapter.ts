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

export const GROQ_CHAT_COMPLETIONS_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODELS_ENDPOINT = 'https://api.groq.com/openai/v1/models';
export const GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';
export const GROQ_TEXT_MODEL = 'openai/gpt-oss-120b';
export const GROQ_ALLOWED_MODELS = new Set<string>([GROQ_VISION_MODEL, GROQ_TEXT_MODEL]);
export const GROQ_DAILY_LIMIT_PER_MODEL = 100;

export function assertGroqAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!GROQ_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'groq',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Groq "${trimmed}" bloqueado pela allowlist gratuita. Permitidos apenas: ${GROQ_VISION_MODEL} (visão) e ${GROQ_TEXT_MODEL} (texto).`,
    });
  }
  return trimmed;
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

function getGroqApiKey(): string {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) {
    throw new ProviderExecutionError({
      providerId: 'groq',
      modelId: GROQ_TEXT_MODEL,
      statusCode: 503,
      retryable: true,
      message: 'GROQ_API_KEY não configurada no servidor.',
    });
  }
  return key;
}

async function callGroqChatCompletion(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const safeModel = assertGroqAllowedModel(params.modelId);
  const apiKey = getGroqApiKey();

  const res = await fetch(GROQ_CHAT_COMPLETIONS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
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
      providerId: 'groq',
      modelId: safeModel,
      statusCode: res.status,
      paymentRequired: res.status === 402 || /billing|credit|upgrade|plan/i.test(detail),
      rateLimited: res.status === 429,
      message: `Groq (${safeModel}) devolveu HTTP ${res.status}: ${detail || 'erro na API Groq.'}`,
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
      providerId: 'groq',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `Groq (${safeModel}) devolveu resposta vazia.`,
    });
  }
  return text.trim();
}

export async function analyzeJewelryWithGroq(params: {
  imageBase64: string;
  mimeType: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const startedAt = Date.now();
  const prompt = buildJewelryAnalysisPrompt(params);
  const rawText = await callGroqChatCompletion({
    modelId: GROQ_VISION_MODEL,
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
    timeoutMs: 35000,
  });

  const obj = extractJsonObjectFromModelText(rawText);
  const sanitized = sanitizeProductAnalysis(obj, {
    providerId: 'groq',
    modelId: GROQ_VISION_MODEL,
  });
  if (!sanitized) {
    throw new ProviderExecutionError({
      providerId: 'groq',
      modelId: GROQ_VISION_MODEL,
      statusCode: 502,
      retryable: true,
      message: 'Groq (qwen/qwen3.8-27b) não devolveu os campos obrigatórios de análise.',
    });
  }

  return {
    analysis: sanitized,
    durationMs: Date.now() - startedAt,
  };
}

export async function generateMarketingCopyWithGroq(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string; modelUsed: string }> {
  const { prompt } = buildMarketingCopyPrompt(params);
  const rawText = await callGroqChatCompletion({
    modelId: GROQ_TEXT_MODEL,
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
      providerId: 'groq',
      modelId: GROQ_TEXT_MODEL,
      statusCode: 502,
      retryable: true,
      message: 'Groq (openai/gpt-oss-120b) devolveu copy incompleta.',
    });
  }
  return { headline, caption, cta, modelUsed: GROQ_TEXT_MODEL };
}

function createGroqAdapter(config: {
  modelId: typeof GROQ_VISION_MODEL | typeof GROQ_TEXT_MODEL;
  modelLabel: string;
  modality: 'vision' | 'text';
  supportsImageInput: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'groq',
    providerLabel: 'Groq (Free Tier)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: config.modality,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: `Free tier compatível OpenAI; teto interno rigoroso de ${GROQ_DAILY_LIMIT_PER_MODEL} pedidos/dia/modelo (sem billing).`,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: GROQ_DAILY_LIMIT_PER_MODEL,
    dailyScope: `groq:${config.modelId}`,
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isGroqConfigured,
    isVerifiedModel: true,
    async editImage(): Promise<EditImageResult> {
      throw new Error(`Groq (${config.modelId}) não edita imagens; executa ${config.modality}.`);
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.GROQ_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'groq',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'GROQ_API_KEY não configurada (pendente verificação de email).',
        };
      }
      try {
        const res = await fetch(GROQ_MODELS_ENDPOINT, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'groq',
            modelId: config.modelId,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `Groq devolveu HTTP ${res.status} ao validar catálogo de modelos (0 tokens gastos).`,
          };
        }
        const json = (await res.json()) as { data?: Array<{ id?: string }> };
        const found = Array.isArray(json.data) && json.data.some((m) => m.id === config.modelId);
        return {
          ok: true,
          providerId: 'groq',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: found
            ? `Chave Groq válida e modelo ${config.modelId} disponível (0 tokens gastos).`
            : `Chave Groq válida (catálogo acessível; confirmar acesso ao ID ${config.modelId}).`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'groq',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const GROQ_ADAPTERS: ImageProviderAdapter[] = [
  createGroqAdapter({
    modelId: GROQ_VISION_MODEL,
    modelLabel: 'Qwen 3.8 27B (Visão Groq)',
    modality: 'vision',
    supportsImageInput: true,
    verifiedStatusNote:
      'Allowlist gratuita Groq para Fase A/B (Visão), 3.º na cadeia Gemini -> Z.ai -> Groq -> OpenRouter.',
  }),
  createGroqAdapter({
    modelId: GROQ_TEXT_MODEL,
    modelLabel: 'GPT-OSS 120B (Copy Groq)',
    modality: 'text',
    supportsImageInput: false,
    verifiedStatusNote:
      'Allowlist gratuita Groq para Copy Editorial, 3.º na cadeia Gemini -> Z.ai -> Groq -> OpenRouter.',
  }),
];
