import type { AiProductAnalysis, ImageProviderId } from '../../types/index.ts';
import type { GeneratedMarketingCopy } from '../geminiMarketing.ts';
import { generateBoutiqueMarketingCopy } from '../geminiMarketing.ts';
import {
  AIHORDE_INPAINTING_MODEL,
  AIHORDE_SDXL_MODEL,
  isAiHordeConfigured,
} from './aihordeAdapter.ts';
import { BRIA_DAILY_LIMIT, BRIA_MODEL_ID, isBriaConfigured } from './briaAdapter.ts';
import { CLIPDROP_DAILY_LIMIT, CLIPDROP_MODEL_ID, isClipdropConfigured } from './clipdropAdapter.ts';
import {
  analyzeJewelryWithGemini,
  GEMINI_TEXT_PRIMARY_MODEL,
} from './geminiAdapter.ts';
import {
  analyzeJewelryWithGroq,
  generateMarketingCopyWithGroq,
  GROQ_DAILY_LIMIT_PER_MODEL,
  GROQ_TEXT_MODEL,
  GROQ_VISION_MODEL,
  isGroqConfigured,
} from './groqAdapter.ts';
import {
  analyzeJewelryWithOpenRouter,
  generateMarketingCopyWithOpenRouter,
  isOpenRouterConfigured,
  OPENROUTER_DAILY_LIMIT,
  OPENROUTER_DAILY_SCOPE,
  OPENROUTER_TEXT_PRIMARY_MODEL,
  OPENROUTER_VISION_PRIMARY_MODEL,
} from './openrouterAdapter.ts';
import {
  analyzeJewelryWithOvh,
  generateMarketingCopyWithOvh,
  isOvhConfigured,
  OVH_DAILY_LIMIT_PER_MODEL,
  OVH_TEXT_MODEL,
  OVH_VISION_MODEL,
} from './ovhAdapter.ts';
import {
  isPiApiConfigured,
  PIAPI_DAILY_LIMIT,
  PIAPI_KONTEXT_MODEL_ID,
} from './piapiAdapter.ts';
import {
  isPixelcutConfigured,
  PIXELCUT_DAILY_LIMIT,
  PIXELCUT_GENERATE_BG_MODEL_ID,
} from './pixelcutAdapter.ts';
import {
  isPollinationsConfigured,
  POLLINATIONS_DAILY_LIMIT,
  POLLINATIONS_KLEIN_MODEL,
  POLLINATIONS_KONTEXT_MODEL,
} from './pollinationsAdapter.ts';
import {
  analyzeJewelryWithRequesty,
  generateMarketingCopyWithRequesty,
  isRequestyConfigured,
  REQUESTY_DAILY_LIMIT,
  REQUESTY_DAILY_SCOPE,
  REQUESTY_TEXT_MODEL,
  REQUESTY_VISION_MODEL,
} from './requestyAdapter.ts';
import {
  isWaveSpeedConfigured,
  WAVESPEED_DAILY_LIMIT,
  WAVESPEED_ULTRA_FAST_MODEL,
} from './wavespeedAdapter.ts';
import {
  analyzeJewelryWithZai,
  generateMarketingCopyWithZai,
  isZaiConfigured,
  ZAI_DAILY_LIMIT_PER_MODEL,
  ZAI_TEXT_MODEL,
  ZAI_VISION_MODEL,
} from './zaiAdapter.ts';
import {
  findAdapter,
  markDailyProviderBlocked,
  reserveDailyProviderSlot,
  writeAiUsageLogRest,
  type DailyQuotaDeps,
} from './registry.ts';
import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  shouldCrossProviderFallback,
  type EditImageRequest,
  type EditImageResult,
} from './types.ts';

export const VISION_FALLBACK_ORDER: readonly ImageProviderId[] = [
  'requesty',
  'ovh',
  'gemini',
  'zai',
  'groq',
  'openrouter',
];

export const COPY_FALLBACK_ORDER: readonly ImageProviderId[] = [
  'requesty',
  'ovh',
  'gemini',
  'zai',
  'groq',
  'openrouter',
];

export const EDIT_FREE_FALLBACK_CHAIN: ReadonlyArray<{
  providerId: ImageProviderId;
  modelId: string;
}> = [
  { providerId: 'pixelcut', modelId: PIXELCUT_GENERATE_BG_MODEL_ID },
  { providerId: 'pollinations', modelId: POLLINATIONS_KONTEXT_MODEL },
  { providerId: 'pollinations', modelId: POLLINATIONS_KLEIN_MODEL },
  { providerId: 'wavespeed', modelId: WAVESPEED_ULTRA_FAST_MODEL },
  { providerId: 'piapi', modelId: PIAPI_KONTEXT_MODEL_ID },
  { providerId: 'aihorde', modelId: AIHORDE_INPAINTING_MODEL },
  { providerId: 'aihorde', modelId: AIHORDE_SDXL_MODEL },
  { providerId: 'huggingface', modelId: 'black-forest-labs/FLUX.1-Kontext-dev' },
];

export interface OrchestratorContext {
  idToken: string;
  performedByUid: string;
  performedByEmail: string;
  dailyQuotaDeps?: DailyQuotaDeps;
  writeLog?: typeof writeAiUsageLogRest;
  now?: Date;
}

export interface VisionCandidate {
  providerId: ImageProviderId;
  modelId: string;
  pricingMode: 'free_tier' | 'free_quota_limited';
  dailyLimit?: number;
  dailyScope?: string;
  isConfigured: () => boolean;
  run: () => Promise<{ analysis: AiProductAnalysis; durationMs: number }>;
}

export interface CopyCandidate {
  providerId: ImageProviderId;
  modelId: string;
  pricingMode: 'free_tier' | 'free_quota_limited';
  dailyLimit?: number;
  dailyScope?: string;
  isConfigured: () => boolean;
  run: () => Promise<GeneratedMarketingCopy & { providerId?: ImageProviderId }>;
}

export interface FallbackAttemptRecord {
  providerId: ImageProviderId;
  modelId: string;
  outcome: 'success' | 'error' | 'skipped';
  reason?: string;
}

function isGeminiApiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export async function analyzeJewelryWithFallback(
  params: {
    imageBase64: string;
    mimeType: string;
    sceneName: string;
    sceneHint: string;
    productNameHint?: string;
  },
  ctx: OrchestratorContext,
  overrideCandidates?: VisionCandidate[],
): Promise<{
  analysis: AiProductAnalysis;
  durationMs: number;
  attempts: FallbackAttemptRecord[];
}> {
  const writeLog = ctx.writeLog ?? writeAiUsageLogRest;
  const candidates: VisionCandidate[] = overrideCandidates ?? [
    {
      providerId: 'requesty',
      modelId: REQUESTY_VISION_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: REQUESTY_DAILY_LIMIT,
      dailyScope: REQUESTY_DAILY_SCOPE,
      isConfigured: isRequestyConfigured,
      run: () => analyzeJewelryWithRequesty(params),
    },
    {
      providerId: 'ovh',
      modelId: OVH_VISION_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: OVH_DAILY_LIMIT_PER_MODEL,
      dailyScope: `ovh:${OVH_VISION_MODEL}`,
      isConfigured: isOvhConfigured,
      run: () => analyzeJewelryWithOvh(params),
    },
    {
      providerId: 'gemini',
      modelId: GEMINI_TEXT_PRIMARY_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: 250,
      dailyScope: 'gemini:text_vision',
      isConfigured: isGeminiApiKeyConfigured,
      run: () => analyzeJewelryWithGemini(params),
    },
    {
      providerId: 'zai',
      modelId: ZAI_VISION_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: ZAI_DAILY_LIMIT_PER_MODEL,
      dailyScope: `zai:${ZAI_VISION_MODEL}`,
      isConfigured: isZaiConfigured,
      run: () => analyzeJewelryWithZai(params),
    },
    {
      providerId: 'groq',
      modelId: GROQ_VISION_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: GROQ_DAILY_LIMIT_PER_MODEL,
      dailyScope: `groq:${GROQ_VISION_MODEL}`,
      isConfigured: isGroqConfigured,
      run: () => analyzeJewelryWithGroq(params),
    },
    {
      providerId: 'openrouter',
      modelId: OPENROUTER_VISION_PRIMARY_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: OPENROUTER_DAILY_LIMIT,
      dailyScope: OPENROUTER_DAILY_SCOPE,
      isConfigured: isOpenRouterConfigured,
      run: () => analyzeJewelryWithOpenRouter(params),
    },
  ];

  const attempts: FallbackAttemptRecord[] = [];
  let lastError: unknown = null;

  for (const cand of candidates) {
    if (!cand.isConfigured()) {
      attempts.push({
        providerId: cand.providerId,
        modelId: cand.modelId,
        outcome: 'skipped',
        reason: 'Chave não configurada.',
      });
      continue;
    }

    if (typeof cand.dailyLimit === 'number') {
      const daily = await reserveDailyProviderSlot({
        idToken: ctx.idToken,
        scope: cand.dailyScope ?? `${cand.providerId}:${cand.modelId}`,
        dailyLimit: cand.dailyLimit,
        performedByEmail: ctx.performedByEmail,
        now: ctx.now,
        deps: ctx.dailyQuotaDeps,
      });
      if (!daily.allowed) {
        attempts.push({
          providerId: cand.providerId,
          modelId: cand.modelId,
          outcome: 'skipped',
          reason:
            daily.blockedReason ||
            `Teto diário atingido (${daily.used}/${daily.limit}).`,
        });
        continue;
      }
    }

    const attemptStart = Date.now();
    try {
      const result = await cand.run();
      attempts.push({
        providerId: cand.providerId,
        modelId: result.analysis.modelId || cand.modelId,
        outcome: 'success',
      });
      return {
        analysis: {
          ...result.analysis,
          providerId: result.analysis.providerId ?? cand.providerId,
        },
        durationMs: result.durationMs,
        attempts,
      };
    } catch (err) {
      lastError = err;
      const safeMsg = redactSensitiveErrorMessage(err);
      const isPayment = err instanceof ProviderExecutionError && err.paymentRequired;
      attempts.push({
        providerId: cand.providerId,
        modelId: cand.modelId,
        outcome: 'error',
        reason: safeMsg,
      });

      if (isPayment) {
        await markDailyProviderBlocked({
          idToken: ctx.idToken,
          scope: cand.dailyScope ?? `${cand.providerId}:${cand.modelId}`,
          reason: safeMsg,
          performedByEmail: ctx.performedByEmail,
          now: ctx.now,
          deps: ctx.dailyQuotaDeps,
        });
      }

      await writeLog({
        idToken: ctx.idToken,
        providerId: cand.providerId,
        modelId: cand.modelId,
        phase: 'analyze',
        status: isPayment ? 'blocked_cost_control' : 'error',
        durationMs: Date.now() - attemptStart,
        pricingMode: cand.pricingMode,
        note: `Fallback automático após falha em ${cand.providerId} (${cand.modelId}).`,
        errorMessage: safeMsg,
        performedByUid: ctx.performedByUid,
        performedByEmail: ctx.performedByEmail,
      });

      if (!shouldCrossProviderFallback(err)) {
        throw err;
      }
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }
  const summary = attempts.map((a) => `${a.providerId}: ${a.reason || a.outcome}`).join(' | ');
  throw new ProviderExecutionError({
    providerId: 'gemini',
    modelId: GEMINI_TEXT_PRIMARY_MODEL,
    statusCode: 503,
    retryable: false,
    message: `Nenhum provedor gratuito de Visão conseguiu responder (${summary || 'chaves ausentes'}). Sem fallback pago.`,
  });
}

export async function generateMarketingCopyWithFallback(
  params: {
    productName: string;
    categoryName: string;
    priceAoaFormatted: string;
    tone: string;
  },
  ctx: OrchestratorContext,
  overrideCandidates?: CopyCandidate[],
): Promise<{
  headline: string;
  caption: string;
  cta: string;
  providerId: ImageProviderId;
  modelUsed: string;
  attempts: FallbackAttemptRecord[];
}> {
  const writeLog = ctx.writeLog ?? writeAiUsageLogRest;
  const candidates: CopyCandidate[] = overrideCandidates ?? [
    {
      providerId: 'requesty',
      modelId: REQUESTY_TEXT_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: REQUESTY_DAILY_LIMIT,
      dailyScope: REQUESTY_DAILY_SCOPE,
      isConfigured: isRequestyConfigured,
      run: async () => {
        const out = await generateMarketingCopyWithRequesty(params);
        return { ...out, providerId: 'requesty' as const };
      },
    },
    {
      providerId: 'ovh',
      modelId: OVH_TEXT_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: OVH_DAILY_LIMIT_PER_MODEL,
      dailyScope: `ovh:${OVH_TEXT_MODEL}`,
      isConfigured: isOvhConfigured,
      run: async () => {
        const out = await generateMarketingCopyWithOvh(params);
        return { ...out, providerId: 'ovh' as const };
      },
    },
    {
      providerId: 'gemini',
      modelId: GEMINI_TEXT_PRIMARY_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: 250,
      dailyScope: 'gemini:text_vision',
      isConfigured: isGeminiApiKeyConfigured,
      run: async () => {
        const out = await generateBoutiqueMarketingCopy(params);
        return { ...out, providerId: 'gemini' as const };
      },
    },
    {
      providerId: 'zai',
      modelId: ZAI_TEXT_MODEL,
      pricingMode: 'free_tier',
      dailyLimit: ZAI_DAILY_LIMIT_PER_MODEL,
      dailyScope: `zai:${ZAI_TEXT_MODEL}`,
      isConfigured: isZaiConfigured,
      run: async () => {
        const out = await generateMarketingCopyWithZai(params);
        return { ...out, providerId: 'zai' as const };
      },
    },
    {
      providerId: 'groq',
      modelId: GROQ_TEXT_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: GROQ_DAILY_LIMIT_PER_MODEL,
      dailyScope: `groq:${GROQ_TEXT_MODEL}`,
      isConfigured: isGroqConfigured,
      run: async () => {
        const out = await generateMarketingCopyWithGroq(params);
        return { ...out, providerId: 'groq' as const };
      },
    },
    {
      providerId: 'openrouter',
      modelId: OPENROUTER_TEXT_PRIMARY_MODEL,
      pricingMode: 'free_quota_limited',
      dailyLimit: OPENROUTER_DAILY_LIMIT,
      dailyScope: OPENROUTER_DAILY_SCOPE,
      isConfigured: isOpenRouterConfigured,
      run: async () => {
        const out = await generateMarketingCopyWithOpenRouter(params);
        return { ...out, providerId: 'openrouter' as const };
      },
    },
  ];

  const attempts: FallbackAttemptRecord[] = [];
  let lastError: unknown = null;

  for (const cand of candidates) {
    if (!cand.isConfigured()) {
      attempts.push({
        providerId: cand.providerId,
        modelId: cand.modelId,
        outcome: 'skipped',
        reason: 'Chave não configurada.',
      });
      continue;
    }

    if (typeof cand.dailyLimit === 'number') {
      const daily = await reserveDailyProviderSlot({
        idToken: ctx.idToken,
        scope: cand.dailyScope ?? `${cand.providerId}:${cand.modelId}`,
        dailyLimit: cand.dailyLimit,
        performedByEmail: ctx.performedByEmail,
        now: ctx.now,
        deps: ctx.dailyQuotaDeps,
      });
      if (!daily.allowed) {
        attempts.push({
          providerId: cand.providerId,
          modelId: cand.modelId,
          outcome: 'skipped',
          reason:
            daily.blockedReason ||
            `Teto diário atingido (${daily.used}/${daily.limit}).`,
        });
        continue;
      }
    }

    const attemptStart = Date.now();
    try {
      const out = await cand.run();
      const usedProvider = out.providerId ?? cand.providerId;
      const usedModel = out.modelUsed || cand.modelId;
      attempts.push({
        providerId: usedProvider,
        modelId: usedModel,
        outcome: 'success',
      });
      return {
        headline: out.headline,
        caption: out.caption,
        cta: out.cta,
        providerId: usedProvider,
        modelUsed: usedModel,
        attempts,
      };
    } catch (err) {
      lastError = err;
      const safeMsg = redactSensitiveErrorMessage(err);
      const isPayment = err instanceof ProviderExecutionError && err.paymentRequired;
      attempts.push({
        providerId: cand.providerId,
        modelId: cand.modelId,
        outcome: 'error',
        reason: safeMsg,
      });

      if (isPayment) {
        await markDailyProviderBlocked({
          idToken: ctx.idToken,
          scope: cand.dailyScope ?? `${cand.providerId}:${cand.modelId}`,
          reason: safeMsg,
          performedByEmail: ctx.performedByEmail,
          now: ctx.now,
          deps: ctx.dailyQuotaDeps,
        });
      }

      await writeLog({
        idToken: ctx.idToken,
        providerId: cand.providerId,
        modelId: cand.modelId,
        phase: 'copy',
        status: isPayment ? 'blocked_cost_control' : 'error',
        durationMs: Date.now() - attemptStart,
        pricingMode: cand.pricingMode,
        note: `Fallback automático após falha em ${cand.providerId} (${cand.modelId}).`,
        errorMessage: safeMsg,
        performedByUid: ctx.performedByUid,
        performedByEmail: ctx.performedByEmail,
      });

      if (!shouldCrossProviderFallback(err)) {
        throw err;
      }
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }
  const summary = attempts.map((a) => `${a.providerId}: ${a.reason || a.outcome}`).join(' | ');
  throw new ProviderExecutionError({
    providerId: 'gemini',
    modelId: GEMINI_TEXT_PRIMARY_MODEL,
    statusCode: 503,
    retryable: false,
    message: `Nenhum provedor gratuito de Copy conseguiu responder (${summary || 'chaves ausentes'}). Sem fallback pago.`,
  });
}

export async function editImageWithFallbackChain(
  params: {
    startFrom?: { providerId: ImageProviderId; modelId: string } | 'auto';
    autoFallback: boolean;
    editRequest: EditImageRequest;
    allowPaidProviders: boolean;
    maxUploadBytes: number;
  },
  ctx: OrchestratorContext,
): Promise<EditImageResult> {
  const writeLog = ctx.writeLog ?? writeAiUsageLogRest;

  const explicitStart =
    params.startFrom && params.startFrom !== 'auto' ? params.startFrom : null;

  const baseChain: Array<{ providerId: ImageProviderId; modelId: string }> =
    !explicitStart
      ? [...EDIT_FREE_FALLBACK_CHAIN]
      : params.autoFallback
        ? [
            explicitStart,
            ...EDIT_FREE_FALLBACK_CHAIN.filter(
              (item) =>
                !(
                  item.providerId === explicitStart.providerId &&
                  item.modelId === explicitStart.modelId
                ),
            ),
          ]
        : [explicitStart];

  const attempts: FallbackAttemptRecord[] = [];
  let lastError: unknown = null;

  for (const target of baseChain) {
    const adapter = findAdapter(target.providerId, target.modelId);
    if (!adapter) continue;

    if (!adapter.isVerifiedModel || !adapter.supportsImageEditing) {
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'skipped',
        reason: 'Modelo não suporta edição de imagem ou não verificado.',
      });
      continue;
    }

    if (adapter.pricingMode === 'paid_per_use' && !params.allowPaidProviders) {
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'skipped',
        reason: 'Bloqueado — sem plano pago.',
      });
      continue;
    }

    if (adapter.quotaBlockedReason && !params.allowPaidProviders) {
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'skipped',
        reason: adapter.quotaBlockedReason,
      });
      continue;
    }

    if (!adapter.isConfigured()) {
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'skipped',
        reason: 'Chave não configurada.',
      });
      continue;
    }

    if (typeof adapter.dailyLimit === 'number') {
      const daily = await reserveDailyProviderSlot({
        idToken: ctx.idToken,
        scope: adapter.dailyScope ?? `${adapter.providerId}:${adapter.modelId}`,
        dailyLimit: adapter.dailyLimit,
        performedByEmail: ctx.performedByEmail,
        now: ctx.now,
        deps: ctx.dailyQuotaDeps,
      });
      if (!daily.allowed) {
        attempts.push({
          providerId: adapter.providerId,
          modelId: adapter.modelId,
          outcome: 'skipped',
          reason:
            daily.blockedReason ||
            `Teto diário interno atingido (${daily.used}/${daily.limit}).`,
        });
        continue;
      }
    }

    const attemptStart = Date.now();
    try {
      const result = await adapter.editImage(params.editRequest);
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'success',
      });
      const fallbackUsed = attempts.filter((a) => a.outcome !== 'success').length > 0;
      return {
        ...result,
        fallbackUsed,
        attempts,
        note:
          fallbackUsed && attempts.length > 1
            ? `${result.note} (Fallback automático após indisponibilidade prévia na cadeia gratuita).`
            : result.note,
      };
    } catch (err) {
      lastError = err;
      const safeMsg = redactSensitiveErrorMessage(err);
      const isPayment = err instanceof ProviderExecutionError && err.paymentRequired;
      attempts.push({
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        outcome: 'error',
        reason: safeMsg,
      });

      if (isPayment) {
        await markDailyProviderBlocked({
          idToken: ctx.idToken,
          scope: adapter.dailyScope ?? `${adapter.providerId}:${adapter.modelId}`,
          reason: safeMsg,
          performedByEmail: ctx.performedByEmail,
          now: ctx.now,
          deps: ctx.dailyQuotaDeps,
        });
      }

      await writeLog({
        idToken: ctx.idToken,
        providerId: adapter.providerId,
        modelId: adapter.modelId,
        phase: 'edit',
        status: isPayment ? 'blocked_cost_control' : 'error',
        durationMs: Date.now() - attemptStart,
        pricingMode: adapter.pricingMode,
        note: params.autoFallback
          ? `Fallback de edição acionado após erro em ${adapter.providerId}.`
          : `Erro na edição em ${adapter.providerId}.`,
        errorMessage: safeMsg,
        performedByUid: ctx.performedByUid,
        performedByEmail: ctx.performedByEmail,
      });

      if (!params.autoFallback || !shouldCrossProviderFallback(err)) {
        throw err;
      }
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }
  const summary = attempts.map((a) => `${a.providerId}: ${a.reason || a.outcome}`).join(' | ');
  throw new ProviderExecutionError({
    providerId: isPixelcutConfigured()
      ? 'pixelcut'
      : isPollinationsConfigured()
        ? 'pollinations'
        : isWaveSpeedConfigured()
          ? 'wavespeed'
          : isPiApiConfigured()
            ? 'piapi'
            : isBriaConfigured()
              ? 'bria'
              : isClipdropConfigured()
                ? 'clipdrop'
                : isAiHordeConfigured()
                  ? 'aihorde'
                  : 'huggingface',
    modelId: PIXELCUT_GENERATE_BG_MODEL_ID,
    statusCode: 503,
    retryable: false,
    message: `Nenhum provedor gratuito de edição está disponível no momento (${summary || 'sem chaves ativas'}). Sem fallback pago (tetos/dia: Pixelcut ${PIXELCUT_DAILY_LIMIT}, Pollinations ${POLLINATIONS_DAILY_LIMIT}, WaveSpeed ${WAVESPEED_DAILY_LIMIT}, PiAPI ${PIAPI_DAILY_LIMIT}, Bria ${BRIA_DAILY_LIMIT}, Clipdrop ${CLIPDROP_DAILY_LIMIT}).`,
  });
}
