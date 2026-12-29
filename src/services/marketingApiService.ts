import { getApiUrl } from '../config/api';
import { auth } from '../config/firebase';
import type {
  AiProductAnalysis,
  CampaignFormat,
  ImageProviderCapability,
  ImageProviderId,
  StudioQuotaSettings,
} from '../types';

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Inicie sessão para utilizar o VASS Creative Studio.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function extractApiErrorText(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed && trimmed !== '[object Object]' ? trimmed : fallback;
  }
  if (value && typeof value === 'object') {
    const rec = value as { message?: unknown; error?: unknown; status?: unknown; code?: unknown };
    if (typeof rec.message === 'string' && rec.message.trim() && rec.message.trim() !== '[object Object]') {
      const prefix =
        typeof rec.code === 'string' && rec.code.trim()
          ? `${rec.code.trim()}: `
          : typeof rec.status === 'string' && rec.status.trim()
            ? `${rec.status.trim()}: `
            : '';
      return `${prefix}${rec.message.trim()}`;
    }
    if (rec.error !== undefined && rec.error !== value) {
      return extractApiErrorText(rec.error, fallback);
    }
    try {
      const json = JSON.stringify(value);
      if (json && json !== '{}') return json.slice(0, 320);
    } catch {
      // ignore circular JSON
    }
  }
  return fallback;
}

export async function fetchStudioProvidersAdmin(): Promise<{
  providers: ImageProviderCapability[];
  quota: StudioQuotaSettings;
  monthlyUsed: number | null;
  quotaAvailable: boolean;
  quotaError: string | null;
}> {
  const headers = await getBearerHeader();
  const res = await fetch(getApiUrl('/api/studio/providers'), { headers });
  const data = (await res.json().catch(() => ({}))) as {
    providers?: ImageProviderCapability[];
    quota?: StudioQuotaSettings;
    monthlyUsed?: number | null;
    quotaAvailable?: boolean;
    quotaError?: unknown;
    error?: unknown;
  };
  if (!Array.isArray(data.providers) || !data.quota) {
    throw new Error(
      extractApiErrorText(data.error ?? data.quotaError, 'Erro ao carregar matriz de providers do estúdio.'),
    );
  }
  const quotaAvailable =
    typeof data.quotaAvailable === 'boolean' ? data.quotaAvailable : res.ok;
  const quotaError =
    !quotaAvailable || data.quotaError
      ? extractApiErrorText(
          data.quotaError ?? data.error,
          'Não foi possível confirmar a quota mensal de IA (fail-closed).',
        )
      : null;
  return {
    providers: data.providers,
    quota: data.quota,
    monthlyUsed: typeof data.monthlyUsed === 'number' ? data.monthlyUsed : null,
    quotaAvailable,
    quotaError,
  };
}

export async function runProviderHealthCheckAdmin(params: {
  providerId: ImageProviderId;
  modelId: string;
}): Promise<{
  ok: boolean;
  providerId: ImageProviderId;
  modelId: string;
  configured: boolean;
  statusCode?: number;
  durationMs: number;
  message: string;
}> {
  const headers = await getBearerHeader();
  const res = await fetch(getApiUrl('/api/studio/providers/health'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    providerId?: ImageProviderId;
    modelId?: string;
    configured?: boolean;
    statusCode?: number;
    durationMs?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok && typeof data.ok !== 'boolean') {
    throw new Error(data.error ?? 'Falha ao testar ligação com o provider.');
  }
  return {
    ok: Boolean(data.ok),
    providerId: data.providerId ?? params.providerId,
    modelId: data.modelId ?? params.modelId,
    configured: Boolean(data.configured),
    statusCode: data.statusCode,
    durationMs: data.durationMs ?? 0,
    message: data.message ?? data.error ?? 'Sem resposta detalhada.',
  };
}

export async function analyzeProductPhotoStudio(params: {
  imageDataUrl: string;
  sceneName: string;
  sceneHint: string;
  productNameHint?: string;
}): Promise<{ analysis: AiProductAnalysis; durationMs: number }> {
  const headers = await getBearerHeader();
  const res = await fetch(getApiUrl('/api/studio/analyze'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    analysis?: AiProductAnalysis;
    durationMs?: number;
    error?: string;
  };
  if (!res.ok || !data.analysis) {
    throw new Error(data.error ?? 'Erro ao analisar a fotografia da peça.');
  }
  return {
    analysis: data.analysis,
    durationMs: data.durationMs ?? 0,
  };
}

export async function editProductPhotoStudio(params: {
  providerId: ImageProviderId;
  modelId: string;
  imageDataUrl: string;
  sceneName: string;
  sceneHint: string;
  artisticDirection: string;
  analysis?: AiProductAnalysis | null;
  aspectRatio?: '1:1' | '4:5' | '9:16' | '16:9';
}): Promise<{
  dataUrl: string;
  mimeType: string;
  providerId: ImageProviderId;
  modelId: string;
  durationMs: number;
  note: string;
}> {
  const headers = await getBearerHeader();
  const res = await fetch(getApiUrl('/api/studio/edit'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    dataUrl?: string;
    mimeType?: string;
    providerId?: ImageProviderId;
    modelId?: string;
    durationMs?: number;
    note?: string;
    error?: string;
  };
  if (!res.ok || !data.dataUrl) {
    throw new Error(data.error ?? 'Erro ao processar edição de imagem.');
  }
  return {
    dataUrl: data.dataUrl,
    mimeType: data.mimeType ?? 'image/png',
    providerId: data.providerId ?? params.providerId,
    modelId: data.modelId ?? params.modelId,
    durationMs: data.durationMs ?? 0,
    note: data.note ?? '',
  };
}

export async function requestMarketingCopy(params: {
  productName: string;
  categoryName: string;
  priceAoaFormatted: string;
  tone: string;
}): Promise<{ headline: string; caption: string; cta: string }> {
  const headers = await getBearerHeader();
  const response = await fetch(getApiUrl('/api/marketing/generate-copy'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await response.json()) as {
    headline?: string;
    caption?: string;
    cta?: string;
    error?: string;
  };
  if (!response.ok || !data.headline || !data.caption) {
    throw new Error(data.error ?? 'Erro ao gerar texto de campanha.');
  }
  return {
    headline: data.headline,
    caption: data.caption,
    cta: data.cta ?? 'Encomendar via WhatsApp',
  };
}

export async function requestMarketingAiImage(params: {
  productName: string;
  categoryName: string;
  format: CampaignFormat;
  customPrompt?: string;
}): Promise<{ dataUrl: string; mimeType: string }> {
  const headers = await getBearerHeader();
  const response = await fetch(getApiUrl('/api/marketing/generate-image'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await response.json()) as {
    dataUrl?: string;
    mimeType?: string;
    error?: string;
  };
  if (!response.ok || !data.dataUrl) {
    throw new Error(
      data.error ??
        'Não foi possível gerar a imagem com IA. Verifique a chave GEMINI_API_KEY nas definições do projeto.',
    );
  }
  return {
    dataUrl: data.dataUrl,
    mimeType: data.mimeType ?? 'image/png',
  };
}
