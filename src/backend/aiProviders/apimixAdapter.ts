import type {
  EditImageRequest,
  EditImageResult,
  HealthCheckResult,
  ImageProviderAdapter,
} from './types.ts';

function isApimixConfigured(): boolean {
  return Boolean(process.env.APMIX_API_KEY?.trim());
}

function createApimixAdapter(config: {
  modelId: 'flux-2-klein-9b' | 'flux-3-image-klein';
  modelLabel: string;
  supportsImageInput: boolean;
  pricingMode: 'paid_per_use' | 'unverified';
  isVerifiedModel: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'apimix',
    providerLabel: 'Apimix.ai',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: false,
    supportsMask: false,
    supportsMultipleReferences: false,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: config.pricingMode,
    pricingNote:
      config.pricingMode === 'paid_per_use'
        ? 'Gateway comercial pago por requisição; requer APMIX_API_KEY ativa e autorização explícita de provider pago.'
        : 'Modelo experimental não verificado no catálogo oficial Apimix.ai.',
    verifiedStatusNote: config.verifiedStatusNote,
    isConfigured: isApimixConfigured,
    isVerifiedModel: config.isVerifiedModel,
    async editImage(_req: EditImageRequest): Promise<EditImageResult> {
      throw new Error(
        `O adaptador Apimix.ai (${config.modelLabel}) não tem contrato de edição com preservação de bijuteria confirmado para execução automática. Utilize um provider verificado para edição multimodal.`,
      );
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.APMIX_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'apimix',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'APMIX_API_KEY não configurada no servidor.',
        };
      }
      try {
        const res = await fetch('https://api.apimix.ai/v1/models', {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        return {
          ok: res.ok,
          providerId: 'apimix',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: res.ok
            ? `Gateway Apimix.ai respondeu (HTTP ${res.status}). ${config.verifiedStatusNote}`
            : `Apimix.ai devolveu HTTP ${res.status}. Verifique APMIX_API_KEY e saldo da conta.`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'apimix',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : 'Erro ao contactar Apimix.ai.',
        };
      }
    },
  };
}

export const APIMIX_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createApimixAdapter({
    modelId: 'flux-2-klein-9b',
    modelLabel: 'FLUX.2-klein-9B (Apimix)',
    supportsImageInput: true,
    pricingMode: 'paid_per_use',
    isVerifiedModel: true,
    verifiedStatusNote:
      'Gateway comercial pago; contrato de inpainting/edição estrita de joalharia não confirmado por omissão.',
  }),
  createApimixAdapter({
    modelId: 'flux-3-image-klein',
    modelLabel: 'FLUX.3-image-klein',
    supportsImageInput: false,
    pricingMode: 'unverified',
    isVerifiedModel: false,
    verifiedStatusNote:
      'Modelo não verificado nem confirmado como suportado em produção — nunca simulado.',
  }),
];
