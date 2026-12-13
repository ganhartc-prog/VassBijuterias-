import type {
  EditImageRequest,
  EditImageResult,
  HealthCheckResult,
  ImageProviderAdapter,
} from './types.ts';

function isNvidiaConfigured(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY?.trim());
}

function createNvidiaAdapter(config: {
  modelId: 'stabilityai/stable-diffusion-3.5-large' | 'black-forest-labs/flux.2-klein-4b';
  modelLabel: string;
  pricingMode: 'free_quota_limited' | 'unverified';
  isVerifiedModel: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'nvidia',
    providerLabel: 'NVIDIA NIM',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    supportsImageInput: false,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 4 * 1024 * 1024,
    pricingMode: config.pricingMode,
    pricingNote:
      config.pricingMode === 'free_quota_limited'
        ? 'Créditos de avaliação gratuitos limitados na NVIDIA NIM; requer chave paga após esgotamento.'
        : 'Disponibilidade e tarifação não verificadas para este identificador no catálogo NIM.',
    verifiedStatusNote: config.verifiedStatusNote,
    isConfigured: isNvidiaConfigured,
    isVerifiedModel: config.isVerifiedModel,
    async editImage(_req: EditImageRequest): Promise<EditImageResult> {
      throw new Error(
        `O endpoint NVIDIA NIM (${config.modelLabel}) não suporta edição preservando o produto original (apenas texto-para-imagem ou modelo não verificado). Use um modelo multimodal com suporte real a imagem de entrada.`,
      );
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.NVIDIA_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'nvidia',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'NVIDIA_API_KEY não configurada no servidor.',
        };
      }
      try {
        const res = await fetch('https://integrate.api.nvidia.com/v1/models', {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        return {
          ok: res.ok,
          providerId: 'nvidia',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: res.ok
            ? `Chave NVIDIA NIM validada (HTTP ${res.status}). Nota: ${config.verifiedStatusNote}`
            : `NVIDIA NIM devolveu HTTP ${res.status}. Verifique a validade da NVIDIA_API_KEY.`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'nvidia',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : 'Erro ao contactar NVIDIA NIM.',
        };
      }
    },
  };
}

export const NVIDIA_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createNvidiaAdapter({
    modelId: 'stabilityai/stable-diffusion-3.5-large',
    modelLabel: 'Stable Diffusion 3.5 Large',
    pricingMode: 'free_quota_limited',
    isVerifiedModel: true,
    verifiedStatusNote:
      'Modelo real no catálogo NIM, mas focado em texto-para-imagem; não garante preservação exacta da bijuteria enviada.',
  }),
  createNvidiaAdapter({
    modelId: 'black-forest-labs/flux.2-klein-4b',
    modelLabel: 'FLUX.2-klein-4B (NIM)',
    pricingMode: 'unverified',
    isVerifiedModel: false,
    verifiedStatusNote:
      'Não verificado na API NVIDIA NIM — mantido em modo diagnóstico apenas, sem execução simulada.',
  }),
];
