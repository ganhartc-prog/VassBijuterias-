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

export const ZAI_CHAT_COMPLETIONS_ENDPOINT = 'https://api.z.ai/api/paas/v4/chat/completions';
export const ZAI_VISION_MODEL = 'glm-4.6v-flash';
export const ZAI_TEXT_MODEL = 'glm-4.7-flash';
export const ZAI_ALLOWED_MODELS = new Set<string>([ZAI_VISION_MODEL, ZAI_TEXT_MODEL]);
export const ZAI_DAILY_LIMIT_PER_MODEL = 100;

export function assertZaiAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!ZAI_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo Z.ai "${trimmed}" bloqueado pela allowlist gratuita. Permitidos apenas: ${ZAI_VISION_MODEL} (visão) e ${ZAI_TEXT_MODEL} (texto).`,
    });
  }
  return trimmed;
}

export function isZaiConfigured(): boolean {
  return Boolean(process.env.ZAI_API_KEY?.trim());
}

function getZaiApiKey(): string {
  const key = process.env.ZAI_API_KEY?.trim();
  if (!key) {
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: ZAI_TEXT_MODEL,
      statusCode: 503,
      retryable: true,
      message: 'ZAI_API_KEY não configurada no servidor.',
    });
  }
  return key;
}

export interface ExtractedZaiResponse {
  contentText: string;
  reasoningText: string;
  hasContent: boolean;
}

export function extractZaiMessagePayload(data: unknown): ExtractedZaiResponse {
  const rec = (data && typeof data === 'object' ? data : {}) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ text?: string }>;
        reasoning_content?: string;
      };
    }>;
  };
  const msg = rec.choices?.[0]?.message;
  const rawContent = msg?.content;
  const contentText = (
    Array.isArray(rawContent)
      ? rawContent.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
      : typeof rawContent === 'string'
        ? rawContent
        : ''
  ).trim();

  const reasoningText = typeof msg?.reasoning_content === 'string' ? msg.reasoning_content.trim() : '';
  return {
    contentText,
    reasoningText,
    hasContent: contentText.length > 0,
  };
}

export function parseZaiJsonWithReasoningFallback(
  extracted: ExtractedZaiResponse,
  modelId: string,
): Record<string, unknown> {
  if (extracted.hasContent) {
    return extractJsonObjectFromModelText(extracted.contentText);
  }
  if (extracted.reasoningText) {
    try {
      return extractJsonObjectFromModelText(extracted.reasoningText);
    } catch {
      throw new ProviderExecutionError({
        providerId: 'zai',
        modelId,
        statusCode: 502,
        retryable: true,
        message: `Z.ai (${modelId}) devolveu apenas raciocínio interno sem JSON final em content.`,
      });
    }
  }
  throw new ProviderExecutionError({
    providerId: 'zai',
    modelId,
    statusCode: 502,
    retryable: true,
    message: `Z.ai (${modelId}) devolveu resposta vazia.`,
  });
}

async function sendZaiChatRequest(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens: number;
  timeoutMs: number;
  includeThinkingDisabled: boolean;
}): Promise<Response> {
  const apiKey = getZaiApiKey();
  const payload: Record<string, unknown> = {
    model: params.modelId,
    messages: params.messages,
    temperature: 0.3,
    max_tokens: params.maxTokens,
  };
  if (params.includeThinkingDisabled) {
    payload.thinking = { type: 'disabled' };
  }

  return fetch(ZAI_CHAT_COMPLETIONS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(params.timeoutMs),
  });
}

async function callZaiChatCompletion(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens?: number;
  timeoutMs?: number;
  allowReasoningFallback?: boolean;
}): Promise<ExtractedZaiResponse> {
  const safeModel = assertZaiAllowedModel(params.modelId);
  const maxTokens = params.maxTokens ?? 1200;
  const timeoutMs = params.timeoutMs ?? 35000;

  let res = await sendZaiChatRequest({
    modelId: safeModel,
    messages: params.messages,
    maxTokens,
    timeoutMs,
    includeThinkingDisabled: true,
  });

  if (!res.ok && res.status === 400) {
    const firstErrText = (await res.text()).slice(0, 240);
    if (/thinking/i.test(firstErrText)) {
      res = await sendZaiChatRequest({
        modelId: safeModel,
        messages: params.messages,
        maxTokens: Math.max(maxTokens, 1024),
        timeoutMs,
        includeThinkingDisabled: false,
      });
    } else {
      const detail = redactSensitiveErrorMessage(firstErrText);
      throw new ProviderExecutionError({
        providerId: 'zai',
        modelId: safeModel,
        statusCode: res.status,
        paymentRequired: false,
        rateLimited: false,
        message: `Z.ai (${safeModel}) devolveu HTTP 400: ${detail || 'erro na API Z.ai.'}`,
      });
    }
  }

  if (!res.ok) {
    const detail = redactSensitiveErrorMessage((await res.text()).slice(0, 240));
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: safeModel,
      statusCode: res.status,
      paymentRequired: res.status === 402 || /insufficient|balance|credit|billing/i.test(detail),
      rateLimited: res.status === 429,
      message: `Z.ai (${safeModel}) devolveu HTTP ${res.status}: ${detail || 'erro na API Z.ai.'}`,
    });
  }

  const data = (await res.json()) as unknown;
  const extracted = extractZaiMessagePayload(data);

  if (!extracted.hasContent && !(params.allowReasoningFallback && extracted.reasoningText)) {
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `Z.ai (${safeModel}) devolveu resposta vazia.`,
    });
  }

  return extracted;
}

export async function analyzeJewelryWithZai(params: {
  imageBase64: string;
  mimeType: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const startedAt = Date.now();
  const prompt = buildJewelryAnalysisPrompt(params);
  const extracted = await callZaiChatCompletion({
    modelId: ZAI_VISION_MODEL,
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
          {
            type: 'text',
            text: prompt,
          },
        ],
      },
    ],
    maxTokens: 1500,
    timeoutMs: 40000,
    allowReasoningFallback: true,
  });

  const obj = parseZaiJsonWithReasoningFallback(extracted, ZAI_VISION_MODEL);
  const sanitized = sanitizeProductAnalysis(obj, {
    providerId: 'zai',
    modelId: ZAI_VISION_MODEL,
  });
  if (!sanitized) {
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: ZAI_VISION_MODEL,
      statusCode: 502,
      retryable: true,
      message: 'Z.ai (glm-4.6v-flash) não devolveu os campos obrigatórios de análise.',
    });
  }

  return {
    analysis: sanitized,
    durationMs: Date.now() - startedAt,
  };
}

export async function generateMarketingCopyWithZai(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string; modelUsed: string }> {
  const { prompt } = buildMarketingCopyPrompt(params);
  const extracted = await callZaiChatCompletion({
    modelId: ZAI_TEXT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 1200,
    timeoutMs: 30000,
    allowReasoningFallback: true,
  });
  const obj = parseZaiJsonWithReasoningFallback(extracted, ZAI_TEXT_MODEL);
  const headline = sanitizePromptInput(obj.headline, 80);
  const caption = sanitizePromptInput(obj.caption, 320);
  const cta = sanitizePromptInput(obj.cta, 45) || 'Encomendar via WhatsApp';
  if (!headline || !caption) {
    throw new ProviderExecutionError({
      providerId: 'zai',
      modelId: ZAI_TEXT_MODEL,
      statusCode: 502,
      retryable: true,
      message: 'Z.ai (glm-4.7-flash) devolveu copy incompleta.',
    });
  }
  return { headline, caption, cta, modelUsed: ZAI_TEXT_MODEL };
}

function createZaiAdapter(config: {
  modelId: typeof ZAI_VISION_MODEL | typeof ZAI_TEXT_MODEL;
  modelLabel: string;
  modality: 'vision' | 'text';
  supportsImageInput: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'zai',
    providerLabel: 'Z.ai (GLM Free)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: config.modality,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_tier',
    pricingNote: `Gratuito confirmado (allowlist estrita: só glm-4.6v-flash e glm-4.7-flash; teto interno ${ZAI_DAILY_LIMIT_PER_MODEL}/dia/modelo).`,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: ZAI_DAILY_LIMIT_PER_MODEL,
    dailyScope: `zai:${config.modelId}`,
    healthCheckConsumesMonthlySlot: true,
    isConfigured: isZaiConfigured,
    isVerifiedModel: true,
    async editImage(): Promise<EditImageResult> {
      throw new Error(`Z.ai (${config.modelId}) não edita imagens; executa ${config.modality}.`);
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      if (!isZaiConfigured()) {
        return {
          ok: false,
          providerId: 'zai',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'ZAI_API_KEY não configurada no servidor.',
        };
      }
      try {
        const extracted = await callZaiChatCompletion({
          modelId: config.modelId,
          messages: [{ role: 'user', content: 'Responde apenas com a palavra OK.' }],
          maxTokens: 128,
          timeoutMs: 15000,
          allowReasoningFallback: false,
        });
        return {
          ok: extracted.hasContent,
          providerId: 'zai',
          modelId: config.modelId,
          configured: true,
          statusCode: 200,
          durationMs: Date.now() - startedAt,
          message: `Z.ai (${config.modelId}) ativo no plano gratuito sem custo.`,
        };
      } catch (err) {
        const statusCode = err instanceof ProviderExecutionError ? err.statusCode : undefined;
        return {
          ok: false,
          providerId: 'zai',
          modelId: config.modelId,
          configured: true,
          statusCode,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const ZAI_ADAPTERS: ImageProviderAdapter[] = [
  createZaiAdapter({
    modelId: ZAI_VISION_MODEL,
    modelLabel: 'GLM-4.6V-Flash (Visão Gratuita)',
    modality: 'vision',
    supportsImageInput: true,
    verifiedStatusNote:
      'Allowlist gratuita Z.ai para Fase A/B (Visão). Fallback automático imediato após Gemini.',
  }),
  createZaiAdapter({
    modelId: ZAI_TEXT_MODEL,
    modelLabel: 'GLM-4.7-Flash (Copy Gratuita)',
    modality: 'text',
    supportsImageInput: false,
    verifiedStatusNote:
      'Allowlist gratuita Z.ai para geração de texto/legendas comerciais (Compositor).',
  }),
];
