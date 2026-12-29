import type {
  AiUsageLog,
  ImageProviderCapability,
  ImageProviderId,
  ProviderPricingMode,
  StudioQuotaSettings,
} from '../../types/index.ts';
import {
  beginFirestoreTransaction,
  commitFirestoreTransaction,
  formatSafeErrorDetail,
  fromFirestoreDoc,
  getFirestoreDbBase,
  getFirestoreDocRest,
  listAllFirestoreCollectionRest,
  rollbackFirestoreTransaction,
  toFirestoreFields,
  type FirestoreDocument,
} from '../firestoreRest.ts';
import { APIMIX_IMAGE_ADAPTERS } from './apimixAdapter.ts';
import { CLOUDFLARE_IMAGE_ADAPTERS } from './cloudflareAdapter.ts';
import { GEMINI_IMAGE_ADAPTERS } from './geminiAdapter.ts';
import { HUGGINGFACE_IMAGE_ADAPTERS } from './huggingfaceAdapter.ts';
import { NVIDIA_IMAGE_ADAPTERS } from './nvidiaAdapter.ts';
import { verifyImageMagicBytes } from '../imageMagic.ts';
import { resolveAdapterCapability, type ImageProviderAdapter } from './types.ts';

export const ALL_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  ...GEMINI_IMAGE_ADAPTERS,
  ...HUGGINGFACE_IMAGE_ADAPTERS,
  ...CLOUDFLARE_IMAGE_ADAPTERS,
  ...NVIDIA_IMAGE_ADAPTERS,
  ...APIMIX_IMAGE_ADAPTERS,
];

export const DEFAULT_STUDIO_QUOTA: StudioQuotaSettings = {
  monthlyLimit: 60,
  allowPaidProviders: false,
  maxImageUploadMb: 5,
};

export class StudioQuotaUnavailableError extends Error {
  readonly statusCode = 503;
  readonly code = 'quota_unavailable';
  constructor(message: string) {
    super(message);
    this.name = 'StudioQuotaUnavailableError';
  }
}

export function findAdapter(
  providerId: ImageProviderId,
  modelId: string,
): ImageProviderAdapter | undefined {
  return ALL_IMAGE_ADAPTERS.find(
    (adapter) => adapter.providerId === providerId && adapter.modelId === modelId,
  );
}

/**
 * Lê studioConfig/settings em modo fail-closed:
 * - Se o documento não existir (null / 404), devolve DEFAULT_STUDIO_QUOTA (60, pagos bloqueados, 5 MB).
 * - Se ocorrer erro de rede/permissão/Firestore, lança StudioQuotaUnavailableError em vez de ignorar.
 */
export async function getStudioQuotaConfig(
  idToken: string,
): Promise<StudioQuotaSettings> {
  let doc: FirestoreDocument | null;
  try {
    doc = await getFirestoreDocRest('studioConfig/settings', idToken);
  } catch (err) {
    const detail = formatSafeErrorDetail(err);
    throw new StudioQuotaUnavailableError(
      `Não foi possível verificar as definições de quota do estúdio (fail-closed): ${detail}`,
    );
  }

  if (!doc) return DEFAULT_STUDIO_QUOTA;
  const parsed = fromFirestoreDoc<Partial<StudioQuotaSettings>>(doc);
  return {
    monthlyLimit: Math.max(1, Math.min(5000, Math.round(Number(parsed.monthlyLimit) || 60))),
    allowPaidProviders: Boolean(parsed.allowPaidProviders),
    maxImageUploadMb: Math.max(1, Math.min(10, Math.round(Number(parsed.maxImageUploadMb) || 5))),
    updatedByEmail: parsed.updatedByEmail,
    updatedAt: parsed.updatedAt,
  };
}

/**
 * Conta o uso mensal UTC a partir da lista completa de registos aiUsageLogs.
 * Exclui apenas entradas bloqueadas (blocked_cost_control) e testes locais sem chave/binding.
 * Qualquer health_check que tenha efetuado chamada real ao provider entra na contagem.
 */
export function countMonthlyUsageFromLogs(
  logs: Array<Partial<AiUsageLog>>,
  now: Date = new Date(),
): number {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();

  let count = 0;
  for (const log of logs) {
    if (log.status === 'blocked_cost_control') {
      continue;
    }
    if (
      log.phase === 'health_check' &&
      typeof log.note === 'string' &&
      /(não configurada|em falta|não verificado|sem chamada de inferência)/i.test(log.note)
    ) {
      continue;
    }
    if (typeof log.createdAt === 'string') {
      const dt = new Date(log.createdAt);
      if (!Number.isNaN(dt.getTime()) && dt.getUTCFullYear() === year && dt.getUTCMonth() === month) {
        count += 1;
      }
    }
  }
  return count;
}

/**
 * Lê todas as páginas de aiUsageLogs via nextPageToken e devolve a contagem mensal UTC.
 * Fail-closed: em caso de falha ou paginação incompleta, lança StudioQuotaUnavailableError.
 */
export async function getMonthlyUsageCount(idToken: string): Promise<number> {
  try {
    const docs = await listAllFirestoreCollectionRest('aiUsageLogs', idToken, {
      pageSize: 300,
      maxPages: 50,
    });
    const parsedLogs = docs.map((d) => fromFirestoreDoc<Partial<AiUsageLog>>(d));
    return countMonthlyUsageFromLogs(parsedLogs);
  } catch (err) {
    const detail = formatSafeErrorDetail(err);
    throw new StudioQuotaUnavailableError(
      `Não foi possível contar o consumo mensal em aiUsageLogs — operação bloqueada por segurança (fail-closed): ${detail}`,
    );
  }
}

export async function listStudioCapabilities(idToken: string): Promise<{
  providers: ImageProviderCapability[];
  quota: StudioQuotaSettings;
  monthlyUsed: number;
}> {
  const [quota, monthlyUsed] = await Promise.all([
    getStudioQuotaConfig(idToken),
    getMonthlyUsageCount(idToken),
  ]);

  const quotaExhausted = monthlyUsed >= quota.monthlyLimit;
  const providers = ALL_IMAGE_ADAPTERS.map((adapter) =>
    resolveAdapterCapability(adapter, quota.allowPaidProviders, quotaExhausted),
  );

  return { providers, quota, monthlyUsed };
}

export interface StudioCapabilitiesSafeResult {
  providers: ImageProviderCapability[];
  quota: StudioQuotaSettings;
  monthlyUsed: number | null;
  quotaAvailable: boolean;
  quotaError: string | null;
  quotaStatusCode: number | null;
}

/**
 * Devolve sempre a matriz completa de providers/modelos para diagnóstico na UI,
 * separando falhas de leitura/contagem de quota (sem esconder os modelos nem abrir geração).
 * Os endpoints de geração continuam estritamente bloqueados via enforceStudioQuotaGate (503).
 */
export async function listStudioCapabilitiesSafe(
  idToken: string,
  deps?: {
    getQuota?: (token: string) => Promise<StudioQuotaSettings>;
    getMonthlyUsed?: (token: string) => Promise<number>;
  },
): Promise<StudioCapabilitiesSafeResult> {
  const getQuota = deps?.getQuota ?? getStudioQuotaConfig;
  const getMonthlyUsed = deps?.getMonthlyUsed ?? getMonthlyUsageCount;

  const [quotaResult, countResult] = await Promise.allSettled([
    getQuota(idToken),
    getMonthlyUsed(idToken),
  ]);

  const quota =
    quotaResult.status === 'fulfilled'
      ? quotaResult.value
      : { ...DEFAULT_STUDIO_QUOTA, allowPaidProviders: false };

  const monthlyUsed = countResult.status === 'fulfilled' ? countResult.value : null;
  const errors: string[] = [];

  if (quotaResult.status === 'rejected') {
    errors.push(formatSafeErrorDetail(quotaResult.reason));
  }
  if (countResult.status === 'rejected') {
    errors.push(formatSafeErrorDetail(countResult.reason));
  }

  const quotaAvailable = errors.length === 0 && monthlyUsed !== null;
  const quotaExhausted = quotaAvailable ? monthlyUsed >= quota.monthlyLimit : false;

  const providers = ALL_IMAGE_ADAPTERS.map((adapter) =>
    resolveAdapterCapability(adapter, quota.allowPaidProviders, quotaExhausted),
  );

  return {
    providers,
    quota,
    monthlyUsed,
    quotaAvailable,
    quotaError: quotaAvailable ? null : errors.join(' | '),
    quotaStatusCode: quotaAvailable ? null : 503,
  };
}

export interface QuotaGateDecision {
  allowed: boolean;
  status?: 402 | 429 | 503;
  error?: string;
  quota?: StudioQuotaSettings;
  monthlyUsed?: number;
}

/**
 * Verificação única e fail-closed antes de QUALQUER chamada a provider IA:
 * - Se não for possível ler studioConfig ou contar aiUsageLogs → bloqueia (503 fail-closed).
 * - Se allowPaidProviders === false e pricingMode === 'paid_per_use' → bloqueia (402) e regista log.
 * - Se monthlyUsed >= quota.monthlyLimit → bloqueia (429) e regista log (sem fallback pago).
 */
export async function enforceStudioQuotaGate(params: {
  idToken: string;
  providerId: ImageProviderId;
  modelId: string;
  phase: 'analyze' | 'edit' | 'health_check' | 'copy';
  pricingMode: ProviderPricingMode;
  performedByUid: string;
  performedByEmail: string;
  startedAt: number;
  deps?: {
    getQuota?: (token: string) => Promise<StudioQuotaSettings>;
    getMonthlyUsed?: (token: string) => Promise<number>;
    writeLog?: typeof writeAiUsageLogRest;
  };
}): Promise<QuotaGateDecision> {
  const getQuota = params.deps?.getQuota ?? getStudioQuotaConfig;
  const getMonthlyUsed = params.deps?.getMonthlyUsed ?? getMonthlyUsageCount;
  const writeLog = params.deps?.writeLog ?? writeAiUsageLogRest;

  let quota: StudioQuotaSettings;
  let monthlyUsed: number;
  try {
    [quota, monthlyUsed] = await Promise.all([
      getQuota(params.idToken),
      getMonthlyUsed(params.idToken),
    ]);
  } catch (err) {
    const msg = formatSafeErrorDetail(err);
    return {
      allowed: false,
      status: 503,
      error: msg,
    };
  }

  if (params.pricingMode === 'paid_per_use' && !quota.allowPaidProviders) {
    await writeLog({
      idToken: params.idToken,
      providerId: params.providerId,
      modelId: params.modelId,
      phase: params.phase,
      status: 'blocked_cost_control',
      durationMs: Date.now() - params.startedAt,
      pricingMode: params.pricingMode,
      note: 'Bloqueado — sem plano pago (allowPaidProviders=false).',
      errorMessage: 'Provider pago não autorizado pela proprietária.',
      performedByUid: params.performedByUid,
      performedByEmail: params.performedByEmail,
    });
    return {
      allowed: false,
      status: 402,
      error: 'Bloqueado — sem plano pago. Modelos pagos por uso estão desativados.',
      quota,
      monthlyUsed,
    };
  }

  if (monthlyUsed >= quota.monthlyLimit) {
    await writeLog({
      idToken: params.idToken,
      providerId: params.providerId,
      modelId: params.modelId,
      phase: params.phase,
      status: 'blocked_cost_control',
      durationMs: Date.now() - params.startedAt,
      pricingMode: params.pricingMode,
      note: `Quota mensal esgotada (${monthlyUsed}/${quota.monthlyLimit}). Sem fallback pago.`,
      errorMessage: 'Limite mensal de operações IA atingido.',
      performedByUid: params.performedByUid,
      performedByEmail: params.performedByEmail,
    });
    return {
      allowed: false,
      status: 429,
      error: `Quota mensal gratuita esgotada (${monthlyUsed}/${quota.monthlyLimit} operações). Nenhuma chamada paga nem fallback automático foi efetuado.`,
      quota,
      monthlyUsed,
    };
  }

  return { allowed: true, quota, monthlyUsed };
}

export async function writeAiUsageLogRest(params: {
  idToken: string;
  providerId: ImageProviderId;
  modelId: string;
  phase: 'analyze' | 'edit' | 'health_check' | 'copy';
  status: 'success' | 'blocked_cost_control' | 'error';
  durationMs: number;
  pricingMode: ProviderPricingMode;
  note: string;
  errorMessage?: string;
  performedByUid: string;
  performedByEmail: string;
}): Promise<void> {
  const logId = `ailog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const { dbPath } = getFirestoreDbBase();
  const tx = await beginFirestoreTransaction(params.idToken);

  try {
    const payload: Record<string, unknown> = {
      id: logId,
      providerId: params.providerId,
      modelId: params.modelId.slice(0, 120),
      phase: params.phase,
      status: params.status,
      durationMs: Math.max(0, Math.min(600000, Math.round(params.durationMs))),
      pricingMode: params.pricingMode,
      note: params.note.slice(0, 240),
      performedByUid: params.performedByUid,
      performedByEmail: params.performedByEmail.slice(0, 160),
    };
    if (params.errorMessage) {
      payload.errorMessage = params.errorMessage.slice(0, 300);
    }

    await commitFirestoreTransaction(
      [
        {
          update: {
            name: `${dbPath}/documents/aiUsageLogs/${logId}`,
            fields: toFirestoreFields(payload),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        },
      ],
      params.idToken,
      tx,
    );
  } catch (err) {
    await rollbackFirestoreTransaction(params.idToken, tx);
    console.error('Aviso: falha ao gravar registo aiUsageLogs:', err);
  }
}

export function parseValidatedImageDataUrl(
  dataUrl: string,
  maxBytes: number,
): { mimeType: string; base64: string; byteLength: number } {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Formato de imagem inválido. Utilize JPG, JPEG, PNG ou WebP.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64 = match[2];
  const buffer = Buffer.from(base64, 'base64');
  const byteLength = buffer.length;
  if (byteLength <= 0 || byteLength > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`Tamanho de imagem excede o limite de segurança (${maxMb} MB).`);
  }
  if (!verifyImageMagicBytes(buffer, mimeType)) {
    throw new Error('Assinatura binária da imagem inválida para o formato indicado.');
  }
  return { mimeType, base64, byteLength };
}
