import {
  buildCombinedEditPrompt,
  type EditImageRequest,
  type EditImageResult,
  type HealthCheckResult,
  type ImageProviderAdapter,
} from './types.ts';

function isHfConfigured(): boolean {
  return Boolean(process.env.HUGGINGFACE_API_KEY?.trim());
}

function createHuggingFaceEditAdapter(config: {
  modelId:
    | 'black-forest-labs/FLUX.1-Kontext-dev'
    | 'Qwen/Qwen-Image-Edit'
    | 'Qwen/Qwen-Image-Edit-2509'
    | 'Qwen/Qwen-Image-Edit-2511'
    | 'black-forest-labs/FLUX.1-dev';
  modelLabel: string;
  supportsImageInput: boolean;
  supportsImageEditing: boolean;
  supportsMultipleReferences: boolean;
  verifiedStatusNote: string;
}): ImageProviderAdapter {
  return {
    providerId: 'huggingface',
    providerLabel: 'Hugging Face',
    modelId: config.modelId,
    modelLabel: config.modelLabel,
    supportsImageInput: config.supportsImageInput,
    supportsImageEditing: config.supportsImageEditing,
    supportsMask: false,
    supportsMultipleReferences: config.supportsMultipleReferences,
    maxImageSizeBytes: 5 * 1024 * 1024,
    pricingMode: 'free_quota_limited',
    pricingNote: 'Créditos mensais gratuitos limitados no Hugging Face Inference Providers; excedente requer plano PRO.',
    verifiedStatusNote: config.verifiedStatusNote,
    isConfigured: isHfConfigured,
    isVerifiedModel: true,
    async editImage(req: EditImageRequest): Promise<EditImageResult> {
      const startedAt = Date.now();
      if (!config.supportsImageEditing) {
        throw new Error(
          `${config.modelLabel} é um modelo apenas de texto-para-imagem e não suporta edição preservando a bijuteria original.`,
        );
      }

      const apiKey = process.env.HUGGINGFACE_API_KEY?.trim();
      if (!apiKey) {
        throw new Error('HUGGINGFACE_API_KEY não configurada no servidor.');
      }

      const prompt = buildCombinedEditPrompt(req);
      const endpoint = `https://router.huggingface.co/hf-inference/models/${config.modelId}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            image: `data:${req.mimeType};base64,${req.imageBase64}`,
          },
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (!response.ok) {
        const errText = (await response.text()).slice(0, 260);
        throw new Error(
          `Hugging Face (${config.modelId}) devolveu HTTP ${response.status}: ${errText || 'sem detalhes do endpoint.'}`,
        );
      }

      const contentType = response.headers.get('content-type') || 'image/png';
      if (contentType.includes('application/json')) {
        const json = (await response.json()) as { error?: string; image?: string };
        if (json.error) {
          throw new Error(`Hugging Face: ${json.error}`);
        }
        if (json.image) {
          return {
            dataUrl: json.image.startsWith('data:')
              ? json.image
              : `data:image/png;base64,${json.image}`,
            mimeType: 'image/png',
            providerId: 'huggingface',
            modelId: config.modelId,
            durationMs: Date.now() - startedAt,
            note: `Edição via Hugging Face (${config.modelLabel}).`,
          };
        }
        throw new Error('Resposta JSON sem imagem devolvida pelo router Hugging Face.');
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      const outMime = contentType.split(';')[0] || 'image/png';
      return {
        dataUrl: `data:${outMime};base64,${buffer.toString('base64')}`,
        mimeType: outMime,
        providerId: 'huggingface',
        modelId: config.modelId,
        durationMs: Date.now() - startedAt,
        note: `Edição concluída via Hugging Face (${config.modelLabel}).`,
      };
    },
    async healthCheck(): Promise<HealthCheckResult> {
      const startedAt = Date.now();
      const apiKey = process.env.HUGGINGFACE_API_KEY?.trim();
      if (!apiKey) {
        return {
          ok: false,
          providerId: 'huggingface',
          modelId: config.modelId,
          configured: false,
          durationMs: Date.now() - startedAt,
          message: 'HUGGINGFACE_API_KEY não configurada no servidor.',
        };
      }
      try {
        const res = await fetch(`https://huggingface.co/api/models/${config.modelId}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10000),
        });
        const ok = res.ok;
        return {
          ok,
          providerId: 'huggingface',
          modelId: config.modelId,
          configured: true,
          statusCode: res.status,
          durationMs: Date.now() - startedAt,
          message: ok
            ? `Token e modelo ${config.modelId} acessíveis no Hugging Face.`
            : `Hugging Face devolveu HTTP ${res.status} ao verificar ${config.modelId}.`,
        };
      } catch (err) {
        return {
          ok: false,
          providerId: 'huggingface',
          modelId: config.modelId,
          configured: true,
          durationMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : 'Erro de rede ao contactar Hugging Face.',
        };
      }
    },
  };
}

export const HUGGINGFACE_IMAGE_ADAPTERS: ImageProviderAdapter[] = [
  createHuggingFaceEditAdapter({
    modelId: 'black-forest-labs/FLUX.1-Kontext-dev',
    modelLabel: 'FLUX.1 Kontext-dev',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMultipleReferences: false,
    verifiedStatusNote: 'Modelo image-to-image instrucional verificado; depende de Inference Provider ativo na conta HF.',
  }),
  createHuggingFaceEditAdapter({
    modelId: 'Qwen/Qwen-Image-Edit',
    modelLabel: 'Qwen-Image-Edit',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMultipleReferences: false,
    verifiedStatusNote: 'Modelo de edição instrucional suportado via HF Inference Providers quando provisionado.',
  }),
  createHuggingFaceEditAdapter({
    modelId: 'Qwen/Qwen-Image-Edit-2509',
    modelLabel: 'Qwen-Image-Edit-2509',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMultipleReferences: true,
    verifiedStatusNote: 'Revisão 2509 com suporte multi-referência sujeito à disponibilidade do router HF.',
  }),
  createHuggingFaceEditAdapter({
    modelId: 'Qwen/Qwen-Image-Edit-2511',
    modelLabel: 'Qwen-Image-Edit-2511',
    supportsImageInput: true,
    supportsImageEditing: true,
    supportsMultipleReferences: true,
    verifiedStatusNote: 'Revisão 2511 sujeita a fila/quota do Inference Provider selecionado no Hugging Face.',
  }),
  createHuggingFaceEditAdapter({
    modelId: 'black-forest-labs/FLUX.1-dev',
    modelLabel: 'FLUX.1-dev',
    supportsImageInput: false,
    supportsImageEditing: false,
    supportsMultipleReferences: false,
    verifiedStatusNote: 'Apenas texto-para-imagem: não aceita fotografia original nem preserva o produto — desativado para edição.',
  }),
];
