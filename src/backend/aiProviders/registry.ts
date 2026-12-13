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
  fromFirestoreDoc,
  getFirestoreDbBase,
  getFirestoreDocRest,
  listFirestoreCollectionRest,
  rollbackFirestoreTransaction,
  toFirestoreFields,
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

export function findAdapter(
  providerId: ImageProviderId,
  modelId: string,
): ImageProviderAdapter | undefined {
  return ALL_IMAGE_ADAPTERS.find(
    (adapter) => adapter.providerId === providerId && adapter.modelId === modelId,
  );
}

export async function getStudioQuotaConfig(
  idToken: string,
): Promise<StudioQuotaSettings> {
  try {
    const doc = await getFirestoreDocRest('studioConfig/settings', idToken);
    if (!doc) return DEFAULT_STUDIO_QUOTA;
    const parsed = fromFirestoreDoc<Partial<StudioQuotaSettings>>(doc);
    return {
      monthlyLimit: Math.max(1, Math.min(5000, Math.round(Number(parsed.monthlyLimit) || 60))),
      allowPaidProviders: Boolean(parsed.allowPaidProviders),
      maxImageUploadMb: Math.max(1, Math.min(10, Math.round(Number(parsed.maxImageUploadMb) || 5))),
      updatedByEmail: parsed.updatedByEmail,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return DEFAULT_STUDIO_QUOTA;
  }
}

export async function getMonthlyUsageCount(idToken: string): Promise<number> {
  try {
    const docs = await listFirestoreCollectionRest('aiUsageLogs', idToken);
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();

    let count = 0;
    for (const d of docs) {
      const log = fromFirestoreDoc<Partial<AiUsageLog>>(d);
      if (log.phase === 'health_check' || log.status === 'blocked_cost_control') {
        continue;
      }
      if (typeof log.createdAt === 'string') {
        const dt = new Date(log.createdAt);
        if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month) {
          count += 1;
        }
      }
    }
    return count;
  } catch {
    return 0;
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

  const providers = ALL_IMAGE_ADAPTERS.map((adapter) =>
    resolveAdapterCapability(adapter, quota.allowPaidProviders),
  );

  return { providers, quota, monthlyUsed };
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
