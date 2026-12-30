import type {
  AiUsageLog,
  ImageProviderCapability,
  ImageProviderId,
  ProviderPricingMode,
  StudioQuotaSettings,
} from '../../types/index.ts';
import {
  commitFirestoreTransaction,
  formatSafeErrorDetail,
  fromFirestoreDoc,
  getFirestoreDbBase,
  getFirestoreDocRest,
  isFirestorePreconditionOrConflictError,
  toFirestoreFields,
  withResourceLocks,
  type FirestoreDocument,
} from '../firestoreRest.ts';
import { AIHORDE_IMAGE_ADAPTERS } from './aihordeAdapter.ts';
import { APIMIX_IMAGE_ADAPTERS } from './apimixAdapter.ts';
import { BRIA_IMAGE_ADAPTERS } from './briaAdapter.ts';
import { CLIPDROP_IMAGE_ADAPTERS } from './clipdropAdapter.ts';
import { CLOUDFLARE_IMAGE_ADAPTERS } from './cloudflareAdapter.ts';
import { GEMINI_IMAGE_ADAPTERS, GEMINI_TEXT_VISION_ADAPTER } from './geminiAdapter.ts';
import { GROQ_ADAPTERS } from './groqAdapter.ts';
import { HUGGINGFACE_IMAGE_ADAPTERS } from './huggingfaceAdapter.ts';
import { NVIDIA_IMAGE_ADAPTERS } from './nvidiaAdapter.ts';
import { OPENROUTER_ADAPTERS } from './openrouterAdapter.ts';
import { OVH_ADAPTERS } from './ovhAdapter.ts';
import { PIAPI_IMAGE_ADAPTERS } from './piapiAdapter.ts';
import { PIXELCUT_IMAGE_ADAPTERS } from './pixelcutAdapter.ts';
import { POLLINATIONS_IMAGE_ADAPTERS } from './pollinationsAdapter.ts';
import { REQUESTY_ADAPTERS } from './requestyAdapter.ts';
import { WAVESPEED_IMAGE_ADAPTERS } from './wavespeedAdapter.ts';
import { ZAI_ADAPTERS } from './zaiAdapter.ts';
import { verifyImageMagicBytes } from '../imageMagic.ts';
import {
  resolveAdapterCapability,
  type DailyCapabilityInfo,
  type ImageProviderAdapter,
} from './types.ts';

export const ALL_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  ...PIXELCUT_IMAGE_ADAPTERS,
  ...POLLINATIONS_IMAGE_ADAPTERS,
  ...REQUESTY_ADAPTERS,
  ...OVH_ADAPTERS,
  ...WAVESPEED_IMAGE_ADAPTERS,
  ...PIAPI_IMAGE_ADAPTERS,
  GEMINI_TEXT_VISION_ADAPTER,
  ...ZAI_ADAPTERS,
  ...GROQ_ADAPTERS,
  ...OPENROUTER_ADAPTERS,
  ...BRIA_IMAGE_ADAPTERS,
  ...CLIPDROP_IMAGE_ADAPTERS,
  ...AIHORDE_IMAGE_ADAPTERS,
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

export interface StudioUsageCounterDoc {
  id: string;
  monthKey: string;
  usedCount: number;
  updatedByEmail: string;
  updatedAt?: string;
}

export function getCurrentUtcMonthKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getStudioUsageDocId(now: Date = new Date()): string {
  return `usage-${getCurrentUtcMonthKey(now)}`;
}

export function getStudioUsageDocPath(now: Date = new Date()): string {
  return `studioConfig/${getStudioUsageDocId(now)}`;
}

export function getCurrentUtcDateKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDailyQuotaDocPath(now: Date = new Date()): string {
  return `studioConfig/daily-${getCurrentUtcDateKey(now)}`;
}

export function sanitizeDailyBucketKey(scope: string): string {
  return scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || 'default';
}

export interface DailyProviderUsageMap {
  counts: Record<string, number>;
  blockedReasons: Record<string, string>;
}

interface DailyProviderDocShape {
  id?: string;
  dateKey?: string;
  counts?: Record<string, number>;
  blockedReasons?: Record<string, string>;
  updatedByEmail?: string;
}

export interface DailyQuotaDeps {
  getDoc?: typeof getFirestoreDocRest;
  commitTx?: typeof commitFirestoreTransaction;
}

function normalizeDailyDoc(doc: FirestoreDocument | null): DailyProviderUsageMap {
  if (!doc) return { counts: {}, blockedReasons: {} };
  const parsed = fromFirestoreDoc<DailyProviderDocShape>(doc);
  const counts: Record<string, number> = {};
  if (parsed.counts && typeof parsed.counts === 'object') {
    for (const [k, v] of Object.entries(parsed.counts)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        counts[k] = Math.floor(n);
      }
    }
  }
  const blockedReasons: Record<string, string> = {};
  if (parsed.blockedReasons && typeof parsed.blockedReasons === 'object') {
    for (const [k, v] of Object.entries(parsed.blockedReasons)) {
      if (typeof v === 'string' && v.trim()) {
        blockedReasons[k] = v.trim().slice(0, 240);
      }
    }
  }
  return { counts, blockedReasons };
}

export async function getDailyProviderUsageMap(
  idToken: string,
  now: Date = new Date(),
  options?: { deps?: DailyQuotaDeps },
): Promise<DailyProviderUsageMap> {
  const docPath = getDailyQuotaDocPath(now);
  const getDoc = options?.deps?.getDoc ?? getFirestoreDocRest;
  try {
    const doc = await getDoc(docPath, idToken);
    return normalizeDailyDoc(doc);
  } catch (err) {
    const detail = formatSafeErrorDetail(err);
    throw new StudioQuotaUnavailableError(
      `Não foi possível verificar os tetos diários (${docPath}) — bloqueado por segurança (fail-closed): ${detail}`,
    );
  }
}

export async function reserveDailyProviderSlot(params: {
  idToken: string;
  scope: string;
  dailyLimit: number;
  performedByEmail: string;
  now?: Date;
  deps?: DailyQuotaDeps;
}): Promise<{ allowed: boolean; used: number; limit: number; blockedReason?: string }> {
  const now = params.now ?? new Date();
  const dateKey = getCurrentUtcDateKey(now);
  const docId = `daily-${dateKey}`;
  const docPath = `studioConfig/${docId}`;
  const bucketKey = sanitizeDailyBucketKey(params.scope);
  const { dbPath } = getFirestoreDbBase();
  const getDoc = params.deps?.getDoc ?? getFirestoreDocRest;
  const commitTx = params.deps?.commitTx ?? commitFirestoreTransaction;
  const updatedByEmail = params.performedByEmail.trim().toLowerCase().slice(0, 160) || 'admin';

  return withResourceLocks([`daily:${docId}`], async () => {
    const MAX_ATTEMPTS = 4;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await getDoc(docPath, params.idToken);
        const state = normalizeDailyDoc(existing);
        const existingReason = state.blockedReasons[bucketKey];
        if (existingReason) {
          return {
            allowed: false,
            used: state.counts[bucketKey] ?? 0,
            limit: params.dailyLimit,
            blockedReason: existingReason,
          };
        }

        const currentUsed = state.counts[bucketKey] ?? 0;
        if (currentUsed >= params.dailyLimit) {
          return {
            allowed: false,
            used: currentUsed,
            limit: params.dailyLimit,
          };
        }

        const nextUsed = currentUsed + 1;
        const nextCounts = { ...state.counts, [bucketKey]: nextUsed };

        if (!existing) {
          await commitTx(
            [
              {
                update: {
                  name: `${dbPath}/documents/${docPath}`,
                  fields: toFirestoreFields({
                    id: docId,
                    dateKey,
                    counts: nextCounts,
                    blockedReasons: state.blockedReasons,
                    updatedByEmail,
                  }),
                },
                updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                currentDocument: { exists: false },
              },
            ],
            params.idToken,
          );
        } else {
          await commitTx(
            [
              {
                update: {
                  name: existing.name || `${dbPath}/documents/${docPath}`,
                  fields: toFirestoreFields({
                    counts: nextCounts,
                    updatedByEmail,
                  }),
                },
                updateMask: { fieldPaths: ['counts', 'updatedByEmail'] },
                updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                currentDocument: existing.updateTime
                  ? { updateTime: existing.updateTime }
                  : { exists: true },
              },
            ],
            params.idToken,
          );
        }

        return {
          allowed: true,
          used: nextUsed,
          limit: params.dailyLimit,
        };
      } catch (err) {
        if (isFirestorePreconditionOrConflictError(err) && attempt < MAX_ATTEMPTS - 1) {
          await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
          continue;
        }
        const detail = formatSafeErrorDetail(err);
        throw new StudioQuotaUnavailableError(
          `Não foi possível reservar teto diário (${docPath}) — bloqueado por segurança (fail-closed): ${detail}`,
        );
      }
    }

    throw new StudioQuotaUnavailableError(
      `Não foi possível reservar teto diário (${docPath}): conflito concorrente persistente.`,
    );
  });
}

export async function markDailyProviderBlocked(params: {
  idToken: string;
  scope: string;
  reason: string;
  performedByEmail: string;
  now?: Date;
  deps?: DailyQuotaDeps;
}): Promise<void> {
  const now = params.now ?? new Date();
  const dateKey = getCurrentUtcDateKey(now);
  const docId = `daily-${dateKey}`;
  const docPath = `studioConfig/${docId}`;
  const bucketKey = sanitizeDailyBucketKey(params.scope);
  const { dbPath } = getFirestoreDbBase();
  const getDoc = params.deps?.getDoc ?? getFirestoreDocRest;
  const commitTx = params.deps?.commitTx ?? commitFirestoreTransaction;
  const updatedByEmail = params.performedByEmail.trim().toLowerCase().slice(0, 160) || 'admin';
  const cleanReason = params.reason.trim().slice(0, 220);

  try {
    await withResourceLocks([`daily:${docId}`], async () => {
      const existing = await getDoc(docPath, params.idToken);
      const state = normalizeDailyDoc(existing);
      const nextReasons = { ...state.blockedReasons, [bucketKey]: cleanReason };

      if (!existing) {
        await commitTx(
          [
            {
              update: {
                name: `${dbPath}/documents/${docPath}`,
                fields: toFirestoreFields({
                  id: docId,
                  dateKey,
                  counts: state.counts,
                  blockedReasons: nextReasons,
                  updatedByEmail,
                }),
              },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            },
          ],
          params.idToken,
        );
      } else {
        await commitTx(
          [
            {
              update: {
                name: existing.name || `${dbPath}/documents/${docPath}`,
                fields: toFirestoreFields({
                  blockedReasons: nextReasons,
                  updatedByEmail,
                }),
              },
              updateMask: { fieldPaths: ['blockedReasons', 'updatedByEmail'] },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: existing.updateTime
                ? { updateTime: existing.updateTime }
                : { exists: true },
            },
          ],
          params.idToken,
        );
      }
    });
  } catch (err) {
    console.warn(
      `[DailyQuota] Aviso: não foi possível persistir bloqueio de ${bucketKey}:`,
      formatSafeErrorDetail(err),
    );
  }
}

/**
 * Conta o uso mensal UTC a partir da lista completa de registos aiUsageLogs.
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
      /(não configurada|em falta|não verificado|sem chamada de inferência|0 créditos consumidos|0 kudos gastos|0 tokens gastos)/i.test(
        log.note,
      )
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

export interface MonthlyUsageDeps {
  getDoc?: typeof getFirestoreDocRest;
  commitTx?: typeof commitFirestoreTransaction;
  listLegacyLogs?: (idToken: string) => Promise<unknown>;
}

export interface MonthlyUsageOptions {
  performedByEmail?: string;
  deps?: MonthlyUsageDeps;
}

function parseUsedCount(doc: FirestoreDocument, docPath: string): number {
  const parsed = fromFirestoreDoc<Partial<StudioUsageCounterDoc>>(doc);
  const val = Number(parsed.usedCount);
  if (!Number.isFinite(val) || val < 0 || !Number.isInteger(val)) {
    throw new Error(`Valor inválido de usedCount em ${docPath}.`);
  }
  return val;
}

export async function getMonthlyUsageCount(
  idToken: string,
  now: Date = new Date(),
  options?: MonthlyUsageOptions,
): Promise<number> {
  const monthKey = getCurrentUtcMonthKey(now);
  const docId = `usage-${monthKey}`;
  const docPath = `studioConfig/${docId}`;
  const getDoc = options?.deps?.getDoc ?? getFirestoreDocRest;
  const commitTx = options?.deps?.commitTx ?? commitFirestoreTransaction;

  let authoritativeUsed: number;
  try {
    const doc = await getDoc(docPath, idToken);
    if (doc) {
      authoritativeUsed = parseUsedCount(doc, docPath);
    } else {
      const email = options?.performedByEmail?.trim().toLowerCase().slice(0, 160);
      if (!email) {
        authoritativeUsed = 0;
      } else {
        const { dbPath } = getFirestoreDbBase();
        await withResourceLocks([`quota:${docId}`], async () => {
          const existingBeforeCommit = await getDoc(docPath, idToken);
          if (!existingBeforeCommit) {
            try {
              await commitTx(
                [
                  {
                    update: {
                      name: `${dbPath}/documents/${docPath}`,
                      fields: toFirestoreFields({
                        id: docId,
                        monthKey,
                        usedCount: 0,
                        updatedByEmail: email,
                      }),
                    },
                    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                    currentDocument: { exists: false },
                  },
                ],
                idToken,
              );
            } catch (initErr) {
              if (!isFirestorePreconditionOrConflictError(initErr)) {
                throw initErr;
              }
            }
          }
        });

        const confirmed = await getDoc(docPath, idToken);
        if (!confirmed) {
          throw new Error(`Documento ${docPath} ausente após tentativa de inicialização.`);
        }
        authoritativeUsed = parseUsedCount(confirmed, docPath);
      }
    }
  } catch (err) {
    const detail = formatSafeErrorDetail(err);
    throw new StudioQuotaUnavailableError(
      `Não foi possível ler ou inicializar o contador mensal (${docPath}) — operação bloqueada por segurança (fail-closed): ${detail}`,
    );
  }

  if (options?.deps?.listLegacyLogs) {
    try {
      await options.deps.listLegacyLogs(idToken);
    } catch (legacyErr) {
      console.warn(
        `[StudioQuota] Aviso: listagem legada de auditoria indisponível; a usar contador mensal autoritativo (${docPath}). Detalhe: ${formatSafeErrorDetail(legacyErr)}`,
      );
    }
  }

  return authoritativeUsed;
}

export interface ReserveSlotResult {
  allowed: boolean;
  previousUsed: number;
  newUsed: number;
}

export async function reserveMonthlyUsageSlot(params: {
  idToken: string;
  monthlyLimit: number;
  performedByEmail: string;
  now?: Date;
  deps?: MonthlyUsageDeps;
}): Promise<ReserveSlotResult> {
  const now = params.now ?? new Date();
  const monthKey = getCurrentUtcMonthKey(now);
  const docId = `usage-${monthKey}`;
  const docPath = `studioConfig/${docId}`;
  const { dbPath } = getFirestoreDbBase();
  const getDoc = params.deps?.getDoc ?? getFirestoreDocRest;
  const commitTx = params.deps?.commitTx ?? commitFirestoreTransaction;
  const updatedByEmail = params.performedByEmail.trim().toLowerCase().slice(0, 160);

  if (!updatedByEmail) {
    throw new StudioQuotaUnavailableError(
      `Não foi possível reservar quota mensal (${docPath}) — operação bloqueada por segurança (fail-closed): Email de administrador ausente para atualizar ${docPath}.`,
    );
  }

  return withResourceLocks([`quota:${docId}`], async () => {
    const MAX_ATTEMPTS = 4;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await getDoc(docPath, params.idToken);
        let previousUsed = 0;

        if (existing) {
          const parsed = fromFirestoreDoc<Partial<StudioUsageCounterDoc>>(existing);
          const val = Number(parsed.usedCount);
          if (!Number.isFinite(val) || val < 0) {
            throw new Error(`Valor inválido de usedCount em ${docPath}.`);
          }
          previousUsed = Math.floor(val);
        }

        if (previousUsed >= params.monthlyLimit) {
          return {
            allowed: false,
            previousUsed,
            newUsed: previousUsed,
          };
        }

        const nextUsed = previousUsed + 1;

        if (!existing) {
          await commitTx(
            [
              {
                update: {
                  name: `${dbPath}/documents/${docPath}`,
                  fields: toFirestoreFields({
                    id: docId,
                    monthKey,
                    usedCount: nextUsed,
                    updatedByEmail,
                  }),
                },
                updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                currentDocument: { exists: false },
              },
            ],
            params.idToken,
          );
        } else {
          await commitTx(
            [
              {
                update: {
                  name: existing.name || `${dbPath}/documents/${docPath}`,
                  fields: toFirestoreFields({
                    usedCount: nextUsed,
                    updatedByEmail,
                  }),
                },
                updateMask: { fieldPaths: ['usedCount', 'updatedByEmail'] },
                updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                currentDocument: existing.updateTime
                  ? { updateTime: existing.updateTime }
                  : { exists: true },
              },
            ],
            params.idToken,
          );
        }

        return {
          allowed: true,
          previousUsed,
          newUsed: nextUsed,
        };
      } catch (err) {
        if (isFirestorePreconditionOrConflictError(err) && attempt < MAX_ATTEMPTS - 1) {
          await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
          continue;
        }
        const detail = formatSafeErrorDetail(err);
        throw new StudioQuotaUnavailableError(
          `Não foi possível reservar quota mensal (${docPath}) — operação bloqueada por segurança (fail-closed): ${detail}`,
        );
      }
    }

    throw new StudioQuotaUnavailableError(
      `Não foi possível reservar quota mensal (${docPath}) — operação bloqueada por segurança (fail-closed): conflito concorrente persistente.`,
    );
  });
}

function buildDailyInfoForAdapter(
  adapter: ImageProviderAdapter,
  dailyMap: DailyProviderUsageMap,
): DailyCapabilityInfo | undefined {
  if (!adapter.dailyScope && typeof adapter.dailyLimit !== 'number') {
    return undefined;
  }
  const bucketKey = sanitizeDailyBucketKey(
    adapter.dailyScope ?? `${adapter.providerId}:${adapter.modelId}`,
  );
  return {
    used: dailyMap.counts[bucketKey] ?? 0,
    limit: adapter.dailyLimit,
    blockedReason: dailyMap.blockedReasons[bucketKey],
  };
}

export async function listStudioCapabilities(
  idToken: string,
  options?: {
    performedByEmail?: string;
    now?: Date;
    monthlyUsageDeps?: MonthlyUsageDeps;
    dailyQuotaDeps?: DailyQuotaDeps;
  },
): Promise<{
  providers: ImageProviderCapability[];
  quota: StudioQuotaSettings;
  monthlyUsed: number;
}> {
  const [quota, monthlyUsed, dailyMap] = await Promise.all([
    getStudioQuotaConfig(idToken),
    getMonthlyUsageCount(idToken, options?.now, {
      performedByEmail: options?.performedByEmail,
      deps: options?.monthlyUsageDeps,
    }),
    getDailyProviderUsageMap(idToken, options?.now, { deps: options?.dailyQuotaDeps }),
  ]);

  const quotaExhausted = monthlyUsed >= quota.monthlyLimit;
  const providers = ALL_IMAGE_ADAPTERS.map((adapter) =>
    resolveAdapterCapability(
      adapter,
      quota.allowPaidProviders,
      quotaExhausted,
      buildDailyInfoForAdapter(adapter, dailyMap),
    ),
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

export async function listStudioCapabilitiesSafe(
  idToken: string,
  deps?: {
    performedByEmail?: string;
    now?: Date;
    getQuota?: (token: string) => Promise<StudioQuotaSettings>;
    getMonthlyUsed?: (token: string) => Promise<number>;
    getDailyUsageMap?: (token: string) => Promise<DailyProviderUsageMap>;
    monthlyUsageDeps?: MonthlyUsageDeps;
    dailyQuotaDeps?: DailyQuotaDeps;
  },
): Promise<StudioCapabilitiesSafeResult> {
  const getQuota = deps?.getQuota ?? getStudioQuotaConfig;
  const getMonthlyUsed =
    deps?.getMonthlyUsed ??
    ((token: string) =>
      getMonthlyUsageCount(token, deps?.now, {
        performedByEmail: deps?.performedByEmail,
        deps: deps?.monthlyUsageDeps,
      }));

  const hasMockedQuotaDeps = Boolean(deps?.getQuota || deps?.getMonthlyUsed || deps?.monthlyUsageDeps);
  const getDailyMap =
    deps?.getDailyUsageMap ??
    (hasMockedQuotaDeps && !deps?.dailyQuotaDeps
      ? async () => ({ counts: {}, blockedReasons: {} })
      : (token: string) =>
          getDailyProviderUsageMap(token, deps?.now, { deps: deps?.dailyQuotaDeps }));

  const [quotaResult, countResult, dailyResult] = await Promise.allSettled([
    getQuota(idToken),
    getMonthlyUsed(idToken),
    getDailyMap(idToken),
  ]);

  const quota =
    quotaResult.status === 'fulfilled'
      ? quotaResult.value
      : { ...DEFAULT_STUDIO_QUOTA, allowPaidProviders: false };

  const monthlyUsed = countResult.status === 'fulfilled' ? countResult.value : null;
  const dailyMap: DailyProviderUsageMap =
    dailyResult.status === 'fulfilled' ? dailyResult.value : { counts: {}, blockedReasons: {} };
  const errors: string[] = [];

  if (quotaResult.status === 'rejected') {
    errors.push(formatSafeErrorDetail(quotaResult.reason));
  }
  if (countResult.status === 'rejected') {
    errors.push(formatSafeErrorDetail(countResult.reason));
  }
  if (dailyResult.status === 'rejected') {
    errors.push(formatSafeErrorDetail(dailyResult.reason));
  }

  const quotaAvailable = errors.length === 0 && monthlyUsed !== null;
  const quotaExhausted = quotaAvailable ? monthlyUsed >= quota.monthlyLimit : false;

  const providers = ALL_IMAGE_ADAPTERS.map((adapter) =>
    resolveAdapterCapability(
      adapter,
      quota.allowPaidProviders,
      quotaExhausted,
      buildDailyInfoForAdapter(adapter, dailyMap),
    ),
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

export async function enforceStudioQuotaGate(params: {
  idToken: string;
  providerId: ImageProviderId;
  modelId: string;
  phase: 'analyze' | 'edit' | 'health_check' | 'copy';
  pricingMode: ProviderPricingMode;
  performedByUid: string;
  performedByEmail: string;
  startedAt: number;
  reserveSlot?: boolean;
  deps?: {
    getQuota?: (token: string) => Promise<StudioQuotaSettings>;
    getMonthlyUsed?: (token: string) => Promise<number>;
    reserveSlot?: (p: {
      idToken: string;
      monthlyLimit: number;
      performedByEmail: string;
    }) => Promise<ReserveSlotResult>;
    writeLog?: typeof writeAiUsageLogRest;
  };
}): Promise<QuotaGateDecision> {
  const getQuota = params.deps?.getQuota ?? getStudioQuotaConfig;
  const writeLog = params.deps?.writeLog ?? writeAiUsageLogRest;
  const shouldReserve = params.reserveSlot ?? true;

  let quota: StudioQuotaSettings;
  try {
    quota = await getQuota(params.idToken);
  } catch (err) {
    return {
      allowed: false,
      status: 503,
      error: formatSafeErrorDetail(err),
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
    };
  }

  if (!shouldReserve) {
    const getMonthlyUsed =
      params.deps?.getMonthlyUsed ??
      ((token: string) =>
        getMonthlyUsageCount(token, new Date(), {
          performedByEmail: params.performedByEmail,
        }));
    let currentUsed: number;
    try {
      currentUsed = await getMonthlyUsed(params.idToken);
    } catch (err) {
      return {
        allowed: false,
        status: 503,
        error: formatSafeErrorDetail(err),
      };
    }
    if (currentUsed >= quota.monthlyLimit) {
      await writeLog({
        idToken: params.idToken,
        providerId: params.providerId,
        modelId: params.modelId,
        phase: params.phase,
        status: 'blocked_cost_control',
        durationMs: Date.now() - params.startedAt,
        pricingMode: params.pricingMode,
        note: `Quota mensal esgotada (${currentUsed}/${quota.monthlyLimit}). Sem fallback pago.`,
        errorMessage: 'Limite mensal de operações IA atingido.',
        performedByUid: params.performedByUid,
        performedByEmail: params.performedByEmail,
      });
      return {
        allowed: false,
        status: 429,
        error: `Quota mensal gratuita esgotada (${currentUsed}/${quota.monthlyLimit} operações). Nenhuma chamada paga nem fallback automático foi efetuado.`,
        quota,
        monthlyUsed: currentUsed,
      };
    }
    return { allowed: true, quota, monthlyUsed: currentUsed };
  }

  const reserveFn =
    params.deps?.reserveSlot ??
    (params.deps?.getMonthlyUsed
      ? async (p: { idToken: string; monthlyLimit: number }) => {
          const prev = await params.deps!.getMonthlyUsed!(p.idToken);
          return prev >= p.monthlyLimit
            ? { allowed: false, previousUsed: prev, newUsed: prev }
            : { allowed: true, previousUsed: prev, newUsed: prev + 1 };
        }
      : reserveMonthlyUsageSlot);

  let reservation: ReserveSlotResult;
  try {
    reservation = await reserveFn({
      idToken: params.idToken,
      monthlyLimit: quota.monthlyLimit,
      performedByEmail: params.performedByEmail,
    });
  } catch (err) {
    return {
      allowed: false,
      status: 503,
      error: formatSafeErrorDetail(err),
    };
  }

  if (!reservation.allowed) {
    await writeLog({
      idToken: params.idToken,
      providerId: params.providerId,
      modelId: params.modelId,
      phase: params.phase,
      status: 'blocked_cost_control',
      durationMs: Date.now() - params.startedAt,
      pricingMode: params.pricingMode,
      note: `Quota mensal esgotada (${reservation.previousUsed}/${quota.monthlyLimit}). Sem fallback pago.`,
      errorMessage: 'Limite mensal de operações IA atingido.',
      performedByUid: params.performedByUid,
      performedByEmail: params.performedByEmail,
    });
    return {
      allowed: false,
      status: 429,
      error: `Quota mensal gratuita esgotada (${reservation.previousUsed}/${quota.monthlyLimit} operações). Nenhuma chamada paga nem fallback automático foi efetuado.`,
      quota,
      monthlyUsed: reservation.previousUsed,
    };
  }

  return { allowed: true, quota, monthlyUsed: reservation.newUsed };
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
    );
  } catch (err) {
    console.error('Aviso: falha ao gravar registo aiUsageLogs:', formatSafeErrorDetail(err));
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
