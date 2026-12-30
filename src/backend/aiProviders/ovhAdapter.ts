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

export const OVH_CHAT_ENDPOINT =
  'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions';
export const OVH_MODELS_ENDPOINT =
  'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/models';

export const OVH_VISION_MODEL = 'qwen3-vl-30b-a3b';
export const OVH_TEXT_MODEL = 'Qwen3.5-9B';

export const OVH_DAILY_LIMIT_PER_MODEL = 40;
export const OVH_ANONYMOUS_RPM_LIMIT = 2;
const OVH_RPM_WINDOW_MS = 60_000;

export const OVH_ALLOWED_MODELS = new Set<string>([OVH_VISION_MODEL, OVH_TEXT_MODEL]);

const ovhModelTimestamps = new Map<string, number[]>();

export function resetOvhRateLimitsForTests(): void {
  ovhModelTimestamps.clear();
}

export function assertOvhAllowedModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (!OVH_ALLOWED_MODELS.has(trimmed)) {
    throw new ProviderExecutionError({
      providerId: 'ovh',
      modelId: trimmed,
      statusCode: 400,
      retryable: false,
      message: `Modelo OVH "${trimmed}" fora da allowlist pública anónima confirmada.`,
    });
  }
  return trimmed;
}

export function checkAndRecordOvhAnonymousRateLimit(
  modelId: string,
  nowMs: number = Date.now(),
): void {
  const prev = ovhModelTimestamps.get(modelId) ?? [];
  const active = prev.filter((ts) => nowMs - ts < OVH_RPM_WINDOW_MS);
  if (active.length >= OVH_ANONYMOUS_RPM_LIMIT) {
    ovhModelTimestamps.set(modelId, active);
    throw new ProviderExecutionError({
      providerId: 'ovh',
      modelId,
      statusCode: 429,
      rateLimited: true,
      retryable: true,
      message: `Limite interno OVH anónimo atingido (${OVH_ANONYMOUS_RPM_LIMIT} req/min para ${modelId}). Acionando fallback gratuito.`,
    });
  }
  active.push(nowMs);
  ovhModelTimestamps.set(modelId, active);
}

export function isOvhConfigured(): boolean {
  // Endpoint público anónimo: não requer chave/secret.
  return true;
}

async function callOvhChat(params: {
  modelId: string;
  messages: Array<Record<string, unknown>>;
  maxTokens: number;
  timeoutMs: number;
  nowMs?: number;
}): Promise<string> {
  const safeModel = assertOvhAllowedModel(params.modelId);
  checkAndRecordOvhAnonymousRateLimit(safeModel, params.nowMs);

  const res = await fetch(OVH_CHAT_ENDPOINT, {
    method: 'POST',
    headers: {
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
    throw new ProviderExecutionError({
      providerId: 'ovh',
      modelId: safeModel,
      statusCode: res.status,
      paymentRequired: res.status === 402,
      rateLimited: res.status === 429,
      retryable: true,
      message:
        res.status === 429
          ? `OVH AI Endpoints (${safeModel}) atingiu limite anónimo 2/min/IP (HTTP 429). Acionando fallback gratuito.`
          : `OVH AI Endpoints (${safeModel}) devolveu HTTP ${res.status}: ${detail || 'erro OVH.'}`,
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
      providerId: 'ovh',
      modelId: safeModel,
      statusCode: 502,
      retryable: true,
      message: `OVH AI Endpoints (${safeModel}) devolveu resposta vazia.`,
    });
  }
  return text.trim();
}

export async function analyzeJewelryWithOvh(params: {
  imageBase64: string;
  mimeType: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const startedAt = Date.now();
  const prompt = buildJewelryAnalysisPrompt(params);
  const rawText = await callOvhChat({
    modelId: OVH_VISION_MODEL,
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
    timeoutMs: 40000,
  });

  const obj = extractJsonObjectFromModelText(rawText);
  const sanitized = sanitizeProductAnalysis(obj, {
    providerId: 'ovh',
    modelId: OVH_VISION_MODEL,
  });
  if (!sanitized) {
    throw new ProviderExecutionError({
      providerId: 'ovh',
      modelId: OVH_VISION_MODEL,
      statusCode: 502,
      retryable: true,
      message: `OVH (${OVH_VISION_MODEL}) não devolveu análise estruturada.`,
    });
  }
  return { analysis: sanitized, durationMs: Date.now() - startedAt };
}

export async function generateMarketingCopyWithOvh(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string; modelUsed: string }> {
  const { prompt } = buildMarketingCopyPrompt(params);
  const rawText = await callOvhChat({
    modelId: OVH_TEXT_MODEL,
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 600,
    timeoutMs: 32000,
  });

  const obj = extractJsonObjectFromModelText(rawText);
  const headline = sanitizePromptInput(obj.headline, 80);
  const caption = sanitizePromptInput(obj.caption, 320);
  const cta = sanitizePromptInput(obj.cta, 45) || 'Encomendar via WhatsApp';
  if (!headline || !caption) {
    throw new ProviderExecutionError({
      providerId: 'ovh',
      modelId: OVH_TEXT_MODEL,
      statusCode: 502,
      retryable: true,
      message: `OVH (${OVH_TEXT_MODEL}) devolveu copy incompleta.`,
    });
  }
  return { headline, caption, cta, modelUsed: OVH_TEXT_MODEL };
}

function createOvhAdapter(config: {
  modelId: typeof OVH_VISION_MODEL | typeof OVH_TEXT_MODEL;
  modelLabel: string;
  modality: 'vision' | 'text';
  supportsImageInput: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'ovh',
    providerLabel: 'OVHcloud AI Endpoints (Anónimo)',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    modality: config.modality,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_tier',
    pricingNote: `Endpoint público anónimo sem chave (2 req/min/IP/modelo); teto interno ${OVH_DAILY_LIMIT_PER_MODEL}/dia por modelo.`,
    verifiedStatusNote: config.verifiedStatusNote,
    dailyLimit: OVH_DAILY_LIMIT_PER_MODEL,
    dailyScope: `ovh:${config.modelId}`,
    healthCheckConsumesMonthlySlot: false,
    isConfigured: isOvhConfigured,
    isVerifiedModel: true,
    async editImage(): Promise<EditImageResult> {
      throw new Error(`OVH (${config.modelId}) não edita imagens; executa ${config.modality}.`);
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      try {
        const res = await fetch(OVH_MODELS_ENDPOINT, {
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return {
            ok: false,
            providerId: 'ovh',
            modelId: config.modelId,
            configured: true,
            statusCode: res.status,
            durationMs: Date.now() - startedAt,
            message: `OVH /v1/models devolveu HTTP ${res.status} (0 tokens gastos).`,
          };
        }
        const json = (await res.json()) as { data?: Array<{ id?: string }> };
        const found = Array.isArray(json.data)
          ? json.data.some((item) => item?.id === config.modelId)
          : false;
        return {
          ok: found,
          providerId: 'ovh',
          modelId: config.modelId,
          configured: true,
          statusCode: found ? 200 : 404,
          durationMs: Date.now() - startedAt,
          message: found
            ? `Catálogo público OVH confirmado sem chave: ${config.modelId} ativo (0 tokens gastos; limite interno 2 req/min/modelo).`
            : `Modelo ${config.modelId} não encontrado no catálogo público OVH /v1/models.`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'ovh',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: redactSensitiveErrorMessage(err),
        };
      }
    },
  };
}

export const OVH_ADAPTERS: ImageProviderAdapter[] = [
  createOvhAdapter({
    modelId: OVH_VISION_MODEL,
    modelLabel: 'Qwen3-VL 30B (Visão OVH Anónimo)',
    modality: 'vision',
    supportsImageInput: true,
    verifiedStatusNote:
      'Catálogo público confirmado em oai.endpoints.kepler.ai.cloud.ovh.net/v1/models (sem secret; rate-limit interno 2 req/min).',
  }),
  createOvhAdapter({
    modelId: OVH_TEXT_MODEL,
    modelLabel: 'Qwen3.5 9B (Copy PT OVH Anónimo)',
    modality: 'text',
    supportsImageInput: false,
    verifiedStatusNote:
      'Catálogo público confirmado em oai.endpoints.kepler.ai.cloud.ovh.net/v1/models (sem secret; rate-limit interno 2 req/min).',
  }),
];
