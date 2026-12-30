import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  ImagePlus,
  Layers,
  Lock,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LUXURY_EASE, tabPanelTransition } from '../../animations/motionPresets';
import { BRAND_INFO, STUDIO_EXPORT_FORMATS, STUDIO_SCENES } from '../../config/brand';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  approveCampaignAdmin,
  associateApprovedImageToProductAdmin,
  fetchAiUsageLogsAdmin,
  fetchCampaignsAdmin,
  fetchStudioQuotaSettingsAdmin,
  saveCampaignAdmin,
  saveStudioQuotaSettingsAdmin,
  upsertBrandAssetAdmin,
} from '../../services/boutiqueService';
import {
  analyzeProductPhotoStudio,
  editProductPhotoStudio,
  fetchStudioProvidersAdmin,
  requestMarketingCopy,
  runProviderHealthCheckAdmin,
} from '../../services/marketingApiService';
import {
  VASS_STUDIO_PHOTO_ASSETS,
  WHATSAPP_NEW_PHOTOS_NOTICE,
} from '../../config/vassStudioAssets';
import type {
  AiProductAnalysis,
  AiUsageLog,
  CampaignFormat,
  ImageProviderCapability,
  MarketingCampaign,
  Product,
  StorageProvider,
  StudioQuotaSettings,
} from '../../types';
import {
  buildWhatsAppContactUrl,
  formatFirestoreTimestamp,
  formatProductPriceLabel,
  isPricePending,
  PRICE_PENDING_LABEL,
} from '../../utils/formatters';
import { REAL_EARRING_MODELS } from '../../config/realProductCatalog';
import { getExportFormatMeta, renderStudioPosterCanvas } from '../../utils/studioCanvas';

export interface StudioIncomingAsset {
  imageUrl: string;
  title: string;
  productId?: string;
  modelCode?: string;
  nonce: number;
}

interface VassCreativeStudioProps {
  products: Product[];
  storageProvider?: StorageProvider;
  incomingAsset?: StudioIncomingAsset | null;
  onReloadCatalog?: () => Promise<void>;
}

type StudioSubTab = 'estudio' | 'compositor' | 'providers';

interface UploadedPhotoMeta {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function getAvailabilityBadge(cap: ImageProviderCapability): {
  label: string;
  toneClass: string;
} {
  switch (cap.availability) {
    case 'ready':
      return {
        label: 'Disponível',
        toneClass: 'text-[#1F6A3C] bg-[#ECF8F0] border-[#BCE3C8]',
      };
    case 'paid_locked':
      return {
        label: 'Bloqueado — sem plano pago',
        toneClass: 'text-[#8B5A12] bg-[#FFF8EB] border-[#E5BD70]',
      };
    case 'quota_exhausted': {
      const dailyHit =
        typeof cap.dailyLimit === 'number' && (cap.dailyUsed ?? 0) >= cap.dailyLimit;
      const paymentHit = /402|pagamento|sem billing|sem quota gratuita/i.test(
        `${cap.pricingNote} ${cap.verifiedStatusNote}`,
      );
      return {
        label: dailyHit
          ? 'Teto diário atingido'
          : paymentHit
            ? 'Sem quota / Bloqueado 402'
            : 'Quota mensal esgotada',
        toneClass: 'text-[#7B3B2D] bg-[#FDF1EE] border-[#E8BEB4]',
      };
    }
    case 'missing_key':
      return {
        label: 'Chave não configurada',
        toneClass: 'text-[#50382D] bg-[#FAF5EF] border-[#EBD5C1]',
      };
    case 'pending':
      return {
        label: 'Pendente de ativação',
        toneClass: 'text-[#8B5A12] bg-[#FFF8EB] border-[#E5BD70]',
      };
    case 'unsupported_editing':
      return {
        label: 'Apenas Texto (Sem edição)',
        toneClass: 'text-[#7B3B2D] bg-[#FDF1EE] border-[#E8BEB4]',
      };
    default:
      return {
        label: 'Não Verificado',
        toneClass: 'text-[#6E6762] bg-[#F5F2EE] border-[#DED6CE]',
      };
  }
}

function getModalityLabel(cap: ImageProviderCapability): string {
  switch (cap.modality) {
    case 'vision':
      return 'Visão (Fase A/B)';
    case 'text':
      return 'Copy / Texto';
    case 'vision_and_text':
      return 'Visão & Copy';
    default:
      return cap.supportsMask ? 'Edição + Inpaint' : cap.supportsImageEditing ? 'Edição Fundo' : 'Texto-Imagem';
  }
}

function getPricingLabel(mode: ImageProviderCapability['pricingMode']): string {
  switch (mode) {
    case 'free_tier':
      return 'Gratuito';
    case 'free_quota_limited':
      return 'Quota limitada';
    case 'paid_per_use':
      return 'Pago por uso';
    default:
      return 'Não verificado';
  }
}

export function VassCreativeStudio({
  products,
  storageProvider = 'local_server',
  incomingAsset = null,
  onReloadCatalog,
}: VassCreativeStudioProps) {
  const { isAdmin } = useAuth();
  const { pushToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [subTab, setSubTab] = useState<StudioSubTab>('estudio');

  // Upload & Foto Original
  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoMeta | null>(null);
  const [linkedProductId, setLinkedProductId] = useState<string>(products[0]?.id ?? '');

  // Cenário & Provider
  const [selectedSceneId, setSelectedSceneId] = useState<string>(STUDIO_SCENES[0].id);
  const [providers, setProviders] = useState<ImageProviderCapability[]>([]);
  const [selectedProviderKey, setSelectedProviderKey] = useState<string>('auto::free-edit-chain');
  const [autoFallbackEnabled, setAutoFallbackEnabled] = useState(true);
  const [loadingProviders, setLoadingProviders] = useState(false);

  // Quota & Logs
  const [quotaSettings, setQuotaSettings] = useState<StudioQuotaSettings>({
    monthlyLimit: 60,
    allowPaidProviders: false,
    maxImageUploadMb: 5,
  });
  const [monthlyUsed, setMonthlyUsed] = useState<number | null>(null);
  const [quotaAvailable, setQuotaAvailable] = useState(false);
  const [savingQuota, setSavingQuota] = useState(false);
  const [usageLogs, setUsageLogs] = useState<AiUsageLog[]>([]);
  const [healthResults, setHealthResults] = useState<
    Record<string, { ok: boolean; message: string; durationMs: number }>
  >({});
  const [testingHealthKey, setTestingHealthKey] = useState<string | null>(null);

  // Pipeline IA Fases A -> E
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AiProductAnalysis | null>(null);
  const [artisticDirection, setArtisticDirection] = useState('');
  const [editingImage, setEditingImage] = useState(false);
  const [editedResultUrl, setEditedResultUrl] = useState<string | null>(null);
  const [editResultNote, setEditResultNote] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [compareZoomMode, setCompareZoomMode] = useState<'side_by_side' | 'only_result'>(
    'side_by_side',
  );
  const [approvedStudioImageUrl, setApprovedStudioImageUrl] = useState<string | null>(null);

  // Compositor & Exportação
  const [exportFormat, setExportFormat] = useState<CampaignFormat>('store_1_1');
  const [headline, setHeadline] = useState('Elegância em cada detalhe');
  const [caption, setCaption] = useState(
    'Peça selecionada da boutique VASS-ACESSÓRIOS em Caála, Huambo. Encomende com entrega combinada via Multicaixa Express ou dinheiro físico.',
  );
  const [tone, setTone] = useState('Editorial de luxo acessível e acolhedor');
  const [includePrice, setIncludePrice] = useState(false);
  const [darkAccentFrame, setDarkAccentFrame] = useState(false);
  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [associatingProduct, setAssociatingProduct] = useState(false);
  const [savedCampaigns, setSavedCampaigns] = useState<MarketingCampaign[]>([]);
  const [quotaError, setQuotaError] = useState<string | null>(null);

  const selectedScene = useMemo(
    () => STUDIO_SCENES.find((s) => s.id === selectedSceneId) ?? STUDIO_SCENES[0],
    [selectedSceneId],
  );

  const selectedProduct = useMemo(
    () => (linkedProductId ? products.find((p) => p.id === linkedProductId) ?? null : null),
    [products, linkedProductId],
  );

  const selectedProductPricePending = useMemo(
    () => isPricePending(selectedProduct),
    [selectedProduct],
  );

  const monthlyQuotaExhausted =
    quotaAvailable && monthlyUsed !== null && monthlyUsed >= quotaSettings.monthlyLimit;

  // Modelos selecionáveis na Fase C: apenas adaptadores de edição de imagem (ocultando pagos quando bloqueados)
  const selectableProviders = useMemo(
    () =>
      providers.filter((p) => {
        if (p.modality && p.modality !== 'image_edit') return false;
        return quotaSettings.allowPaidProviders ? true : p.pricingMode !== 'paid_per_use';
      }),
    [providers, quotaSettings.allowPaidProviders],
  );

  const isAutoChainSelected = selectedProviderKey === 'auto::free-edit-chain';
  const hasAnyReadyEditProvider = useMemo(
    () => selectableProviders.some((p) => p.availability === 'ready'),
    [selectableProviders],
  );

  const studioPhotoCatalogOptions = useMemo(() => {
    const seen = new Set<string>();
    const vassAssets = VASS_STUDIO_PHOTO_ASSETS.filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
    const modModels = REAL_EARRING_MODELS.filter((item) => {
      if (seen.has(item.studioImageUrl)) return false;
      seen.add(item.studioImageUrl);
      return true;
    });
    return { vassAssets, modModels };
  }, []);

  const selectedProvider = useMemo(() => {
    if (isAutoChainSelected) return null;
    const [pId, ...mParts] = selectedProviderKey.split('::');
    const mId = mParts.join('::');
    return (
      selectableProviders.find((p) => p.providerId === pId && p.modelId === mId) ??
      selectableProviders.find((p) => p.availability === 'ready') ??
      selectableProviders[0] ??
      null
    );
  }, [isAutoChainSelected, selectableProviders, selectedProviderKey]);

  const loadStudioMeta = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingProviders(true);
    try {
      const [provRes, quotaRes, logsRes, campRes] = await Promise.all([
        fetchStudioProvidersAdmin(),
        fetchStudioQuotaSettingsAdmin().catch(() => null),
        fetchAiUsageLogsAdmin().catch(() => []),
        fetchCampaignsAdmin().catch(() => []),
      ]);
      setProviders(provRes.providers);
      setMonthlyUsed(provRes.monthlyUsed);
      setQuotaAvailable(provRes.quotaAvailable);
      setQuotaSettings(quotaRes ?? provRes.quota);
      setUsageLogs(logsRes);
      setSavedCampaigns(campRes);
      setQuotaError(provRes.quotaError);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : typeof error === 'string'
            ? error
            : 'Falha ao carregar dados do estúdio.';
      setQuotaAvailable(false);
      setMonthlyUsed(null);
      setQuotaError(msg);
      pushToast({ type: 'error', title: 'Erro no Estúdio', description: msg });
    } finally {
      setLoadingProviders(false);
    }
  }, [isAdmin, pushToast]);

  useEffect(() => {
    void loadStudioMeta();
  }, [loadStudioMeta]);

  useEffect(() => {
    if (selectedProductPricePending && includePrice) {
      setIncludePrice(false);
    }
  }, [selectedProductPricePending, includePrice]);

  const loadPhotoFromUrl = useCallback(
    async (imageUrl: string, fileNameHint: string, titleHint?: string) => {
      try {
        let dataUrl = imageUrl;
        let mime = 'image/jpeg';
        let sizeBytes = 0;

        if (!imageUrl.startsWith('data:image/')) {
          const res = await fetch(imageUrl);
          const blob = await res.blob();
          mime = blob.type && ACCEPTED_MIME_TYPES.has(blob.type) ? blob.type : 'image/jpeg';
          sizeBytes = blob.size;
          dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
            reader.readAsDataURL(blob);
          });
        } else {
          sizeBytes = Math.round((imageUrl.length * 3) / 4);
        }

        const img = new Image();
        img.onload = () => {
          setUploadedPhoto({
            dataUrl,
            fileName: fileNameHint,
            mimeType: mime,
            sizeBytes,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
          setAnalysis(null);
          setEditedResultUrl(null);
          setEditError(null);
          setEditResultNote(null);
          setApprovedStudioImageUrl(null);
          if (titleHint) {
            setHeadline(titleHint);
          }
        };
        img.src = dataUrl;
      } catch {
        pushToast({
          type: 'error',
          title: 'Não foi possível carregar a fotografia selecionada',
          description: 'Carregue a fotografia diretamente do seu dispositivo.',
        });
      }
    },
    [pushToast],
  );

  useEffect(() => {
    if (!incomingAsset?.imageUrl) return;
    if (incomingAsset.productId && products.some((p) => p.id === incomingAsset.productId)) {
      setLinkedProductId(incomingAsset.productId);
    }
    setSubTab('estudio');
    void loadPhotoFromUrl(
      incomingAsset.imageUrl,
      `${incomingAsset.modelCode || 'vass-peca'}.jpg`,
      incomingAsset.title,
    );
  }, [incomingAsset, products, loadPhotoFromUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_MIME_TYPES.has(file.type.toLowerCase())) {
      pushToast({
        type: 'error',
        title: 'Formato não suportado',
        description: 'Carregue apenas fotografias JPG, JPEG, PNG ou WebP.',
      });
      e.target.value = '';
      return;
    }

    const maxBytes = quotaSettings.maxImageUploadMb * 1024 * 1024;
    if (file.size > maxBytes) {
      pushToast({
        type: 'error',
        title: 'Fotografia demasiado grande',
        description: `O limite atual é ${quotaSettings.maxImageUploadMb} MB. Reduza ou selecione outra foto.`,
      });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        setUploadedPhoto({
          dataUrl,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
        setAnalysis(null);
        setEditedResultUrl(null);
        setEditError(null);
        setEditResultNote(null);
        setArtisticDirection('');
      };
      img.onerror = () => {
        pushToast({
          type: 'error',
          title: 'Imagem corrompida',
          description: 'Não foi possível ler as dimensões da fotografia selecionada.',
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleLoadProductPhoto = async () => {
    if (!selectedProduct?.imageUrl) return;
    try {
      const res = await fetch(selectedProduct.imageUrl);
      const blob = await res.blob();
      const mime = blob.type && ACCEPTED_MIME_TYPES.has(blob.type) ? blob.type : 'image/jpeg';
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const img = new Image();
        img.onload = () => {
          setUploadedPhoto({
            dataUrl,
            fileName: `${selectedProduct.id}.jpg`,
            mimeType: mime,
            sizeBytes: blob.size,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
          setAnalysis(null);
          setEditedResultUrl(null);
          setEditError(null);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(blob);
    } catch {
      pushToast({
        type: 'error',
        title: 'Não foi possível carregar a foto do catálogo',
        description: 'Carregue a fotografia diretamente do seu dispositivo.',
      });
    }
  };

  const handleRemoveUploadedPhoto = () => {
    setUploadedPhoto(null);
    setAnalysis(null);
    setEditedResultUrl(null);
    setEditError(null);
    setEditResultNote(null);
    setArtisticDirection('');
  };

  const handleRunAnalysis = async () => {
    if (!uploadedPhoto) {
      pushToast({ type: 'error', title: 'Carregue primeiro a fotografia da peça.' });
      return;
    }
    setAnalyzing(true);
    setEditError(null);
    try {
      const res = await analyzeProductPhotoStudio({
        imageDataUrl: uploadedPhoto.dataUrl,
        sceneName: selectedScene.name,
        sceneHint: selectedScene.promptHint,
        productNameHint: selectedProduct?.name,
      });
      setAnalysis(res.analysis);
      setArtisticDirection(res.analysis.artisticDirection);
      pushToast({
        type: 'success',
        title: 'Fases A e B concluídas',
        description: `Peça identificada: ${res.analysis.jewelryType}`,
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro na análise visual.';
      pushToast({ type: 'error', title: 'Falha na Fase A/B', description: msg });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunEdit = async () => {
    if (!uploadedPhoto) {
      pushToast({ type: 'error', title: 'Carregue a fotografia original antes de editar.' });
      return;
    }
    if (!isAutoChainSelected && !selectedProvider) {
      pushToast({ type: 'error', title: 'Selecione um provider de imagem.' });
      return;
    }

    setEditingImage(true);
    setEditError(null);
    setEditResultNote(null);

    try {
      const ratioMap = getExportFormatMeta(exportFormat).ratioLabel;
      const safeRatio =
        ratioMap === '4:5' || ratioMap === '9:16'
          ? ratioMap
          : ratioMap === '1.91:1'
            ? '16:9'
            : '1:1';

      const result = await editProductPhotoStudio({
        providerId: isAutoChainSelected ? 'auto' : selectedProvider!.providerId,
        modelId: isAutoChainSelected ? 'free-edit-chain' : selectedProvider!.modelId,
        autoFallback: isAutoChainSelected ? true : autoFallbackEnabled,
        imageDataUrl: uploadedPhoto.dataUrl,
        sceneName: selectedScene.name,
        sceneHint: selectedScene.promptHint,
        artisticDirection:
          artisticDirection.trim() ||
          `Integrar cuidadosamente a peça no cenário ${selectedScene.name} mantendo sombras suaves e fidelidade absoluta.`,
        analysis,
        aspectRatio: safeRatio,
      });

      setEditedResultUrl(result.dataUrl);
      setEditResultNote(result.note);
      pushToast({
        type: 'success',
        title: `Fase C concluída (${result.providerId}) — Valide na Fase D`,
        description: result.fallbackUsed
          ? `Executado com fallback automático para ${result.providerId} · ${result.modelId}. Compare antes de aprovar.`
          : 'Compare o original e o resultado lado a lado antes de aprovar.',
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Falha na edição com IA.';
      setEditError(msg);
      pushToast({
        type: 'error',
        title: 'Edição interrompida',
        description: msg,
      });
      void loadStudioMeta();
    } finally {
      setEditingImage(false);
    }
  };

  const handleApproveResult = () => {
    if (!editedResultUrl) return;
    setApprovedStudioImageUrl(editedResultUrl);
    setDarkAccentFrame(selectedSceneId === 'royal_black');
    setSubTab('compositor');
    pushToast({
      type: 'success',
      title: 'Resultado aprovado na Fase E',
      description: 'Imagem aplicada ao Compositor de Campanhas e pronta para exportação.',
    });
  };

  const handleDiscardResult = () => {
    setEditedResultUrl(null);
    setEditResultNote(null);
    setEditError(null);
    pushToast({ type: 'info', title: 'Resultado descartado' });
  };

  const activePosterVisualUrl = useMemo(() => {
    if (approvedStudioImageUrl) return approvedStudioImageUrl;
    if (!selectedScene.isProceduralCanvas && selectedScene.imageUrl) {
      return uploadedPhoto?.dataUrl ?? selectedScene.imageUrl;
    }
    return uploadedPhoto?.dataUrl ?? selectedProduct?.imageUrl ?? null;
  }, [approvedStudioImageUrl, selectedScene, uploadedPhoto, selectedProduct]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || subTab !== 'compositor') return;
    void renderStudioPosterCanvas(canvas, {
      format: exportFormat,
      headline,
      product: selectedProduct,
      visualSourceUrl: activePosterVisualUrl,
      proceduralScene: selectedScene.isProceduralCanvas ? selectedScene : null,
      includePrice,
      darkAccentFrame,
    });
  }, [
    subTab,
    exportFormat,
    headline,
    selectedProduct,
    activePosterVisualUrl,
    selectedScene,
    includePrice,
    darkAccentFrame,
  ]);

  const handleGenerateCopy = async () => {
    if (!selectedProduct) return;
    if (quotaError) {
      pushToast({
        type: 'error',
        title: 'Quota indisponível (bloqueio de segurança)',
        description: quotaError,
      });
      return;
    }
    if (monthlyQuotaExhausted) {
      pushToast({
        type: 'error',
        title: 'Quota mensal gratuita esgotada',
        description: `Limite atingido (${monthlyUsed ?? quotaSettings.monthlyLimit}/${quotaSettings.monthlyLimit}). Sem fallback pago.`,
      });
      return;
    }
    setGeneratingCopy(true);
    try {
      const pricePayload = isPricePending(selectedProduct)
        ? PRICE_PENDING_LABEL
        : formatProductPriceLabel(selectedProduct);
      const res = await requestMarketingCopy({
        productName: selectedProduct.name,
        categoryName: selectedProduct.categoryName,
        priceAoaFormatted: pricePayload,
        tone,
      });
      const safeCaption = res.caption.replace(/\b0(?:[.,]0+)?\s*(?:kz|aoa)\b/gi, PRICE_PENDING_LABEL);
      setHeadline(res.headline);
      setCaption(safeCaption);
      pushToast({
        type: 'success',
        title: `Texto editorial gerado (${res.providerId || 'gemini'})`,
        description: res.modelId ? `Modelo gratuito: ${res.modelId}` : undefined,
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao gerar texto.';
      pushToast({ type: 'error', title: 'Falha ao gerar texto', description: msg });
      void loadStudioMeta();
    } finally {
      setGeneratingCopy(false);
    }
  };

  const handleDownloadPoster = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `vass-creative-${selectedProduct?.id || 'peca'}-${exportFormat}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    pushToast({ type: 'success', title: 'Arte comercial descarregada em PNG' });
  };

  const handleSaveCampaign = async (_approveImmediately = false) => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedProduct) return;
    setSavingCampaign(true);
    try {
      const link = document.createElement('a');
      link.download = `vass-creative-${selectedProduct.id || 'peca'}-${exportFormat}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      pushToast({
        type: 'info',
        title: 'Arte descarregada localmente (0 Kz)',
        description: `${WHATSAPP_NEW_PHOTOS_NOTICE}. O envio para Firebase Storage está desativado.`,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao descarregar arte.';
      pushToast({ type: 'error', title: 'Falha ao descarregar', description: msg });
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleAssociateApprovedToProduct = async (imageSourceUrl: string, setAsPrimary = true) => {
    if (!selectedProduct) {
      pushToast({ type: 'error', title: 'Selecione um produto do catálogo primeiro.' });
      return;
    }
    setAssociatingProduct(true);
    try {
      if (imageSourceUrl.startsWith('data:image/')) {
        pushToast({
          type: 'info',
          title: 'Use a Biblioteca de Assets (0 Kz)',
          description: `${WHATSAPP_NEW_PHOTOS_NOTICE}. Não é possível enviar ficheiros para Firebase Storage.`,
        });
        return;
      }
      await associateApprovedImageToProductAdmin({
        productId: selectedProduct.id,
        imageUrl: imageSourceUrl,
        title: `Foto aprovada do Estúdio — ${selectedProduct.name}`,
        setAsPrimary,
      });
      await onReloadCatalog?.();
      pushToast({
        type: 'success',
        title: `Imagem associada a "${selectedProduct.name}"`,
        description: 'O catálogo oficial da loja já utiliza esta fotografia aprovada.',
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao associar imagem.';
      pushToast({ type: 'error', title: 'Falha ao associar ao produto', description: msg });
    } finally {
      setAssociatingProduct(false);
    }
  };

  const handleTestHealth = async (cap: ImageProviderCapability) => {
    const key = `${cap.providerId}::${cap.modelId}`;
    setTestingHealthKey(key);
    try {
      const res = await runProviderHealthCheckAdmin({
        providerId: cap.providerId,
        modelId: cap.modelId,
      });
      setHealthResults((prev) => ({
        ...prev,
        [key]: { ok: res.ok, message: res.message, durationMs: res.durationMs },
      }));
      pushToast({
        type: res.ok ? 'success' : 'info',
        title: `${cap.providerLabel}: ${res.ok ? 'Ligação confirmada' : 'Aviso de ligação'}`,
        description: res.message,
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao testar ligação.';
      pushToast({ type: 'error', title: 'Erro no teste', description: msg });
    } finally {
      setTestingHealthKey(null);
    }
  };

  const handleSaveQuotaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuota(true);
    try {
      await saveStudioQuotaSettingsAdmin({
        monthlyLimit: quotaSettings.monthlyLimit,
        allowPaidProviders: quotaSettings.allowPaidProviders,
        maxImageUploadMb: quotaSettings.maxImageUploadMb,
      });
      pushToast({
        type: 'success',
        title: 'Controlo de custos atualizado',
        description: quotaSettings.allowPaidProviders
          ? 'Atenção: providers pagos autorizados manualmente.'
          : 'Modo económico ativo: chamadas pagas bloqueadas.',
      });
      void loadStudioMeta();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao gravar definições.';
      pushToast({ type: 'error', title: 'Erro ao gravar', description: msg });
    } finally {
      setSavingQuota(false);
    }
  };

  const usagePercent =
    quotaAvailable && monthlyUsed !== null
      ? Math.min(100, Math.round((monthlyUsed / Math.max(1, quotaSettings.monthlyLimit)) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho Editorial do Estúdio */}
      <section className="bg-[#11100F] text-white rounded-2xl p-6 sm:p-8 border border-[#C49343]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.24em] text-[#E5BD70] font-semibold">
            Estúdio Fotográfico &amp; Marketing · {BRAND_INFO.name}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            VASS CREATIVE STUDIO
          </h2>
          <p className="text-sm text-[#EBD5C1]">
            Transforma cada peça numa experiência visual. Fotografia comercial com preservação
            integral da bijuteria, tipografia editorial real e controlo estrito de custos.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 min-w-[200px]">
            <div className="flex items-center justify-between text-[11px] text-[#EBD5C1] mb-1.5">
              <span>Consumo mensal IA</span>
              <span className="font-semibold text-white tabular-nums">
                {quotaAvailable && monthlyUsed !== null ? monthlyUsed : '—'} / {quotaSettings.monthlyLimit}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full w-full bg-[#C49343] origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0.02, usagePercent / 100)})` }}
              />
            </div>
            <p className="text-[10px] text-[#EBD5C1]/80 mt-1.5">
              {quotaSettings.allowPaidProviders
                ? 'Providers pagos autorizados manualmente'
                : 'Modo económico ativo (pagos bloqueados)'}
            </p>
          </div>
        </div>
      </section>

      {(quotaError || monthlyQuotaExhausted) && (
        <div
          role="alert"
          className="rounded-xl border border-[#7B3B2D]/40 bg-[#FDF3F0] px-4 py-3 text-xs text-[#7B3B2D] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {quotaError
                ? 'Bloqueio preventivo (fail-closed): não foi possível confirmar a quota mensal.'
                : `Quota mensal gratuita esgotada (${monthlyUsed ?? quotaSettings.monthlyLimit}/${quotaSettings.monthlyLimit}).`}
            </p>
            <p className="text-[11px] opacity-90">
              {quotaError
                ? quotaError
                : 'Todas as chamadas a providers de IA estão bloqueadas até ao próximo mês UTC. Sem fallback pago.'}
            </p>
          </div>
        </div>
      )}

      {/* Navegação interna do Estúdio com indicador animado */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#EBD5C1] pb-3">
        {(
          [
            {
              id: 'estudio',
              label: 'Estúdio Fotográfico (Fases A–E)',
              icon: Wand2,
            },
            {
              id: 'compositor',
              label: 'Compositor & Exportação',
              icon: Layers,
            },
            {
              id: 'providers',
              label: 'Providers, Capacidades & Custos',
              icon: SlidersHorizontal,
            },
          ] as Array<{
            id: StudioSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'text-white'
                  : 'bg-white border border-[#EBD5C1] text-[#50382D] hover:bg-[#FAF5EF]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="studio-subtab-pill"
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  className="absolute inset-0 rounded-xl bg-[#11100F]"
                />
              )}
              <Icon className="relative z-10 w-4 h-4 text-[#E5BD70]" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-ABA 1: ESTÚDIO FOTOGRÁFICO DE 3 ÁREAS (FASES A–E) */}
      <AnimatePresence mode="wait">
        {subTab === 'estudio' && (
          <motion.div
            key="studio-tab-estudio"
            variants={tabPanelTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-6"
          >
          {/* Seleção de Cenários Reutilizáveis */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#11100F]">
                  Cenários Reutilizáveis da Boutique (8 Cenários)
                </h3>
                <p className="text-xs text-[#50382D]">
                  Superfícies sem bijuterias pré-geradas, prontas para receber a peça original da
                  fotografia enviada.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#C49343] whitespace-nowrap">
                Ativo: {selectedScene.name}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
              {STUDIO_SCENES.map((scene) => {
                const isSelected = scene.id === selectedSceneId;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setSelectedSceneId(scene.id)}
                    className={`group text-left rounded-xl overflow-hidden border transition-all ${
                      isSelected
                        ? 'border-[#C49343] ring-2 ring-[#C49343]/30 bg-[#FAF5EF]'
                        : 'border-[#EBD5C1] bg-white hover:border-[#C49343]/60'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden relative">
                      {scene.imageUrl ? (
                        <img
                          src={scene.imageUrl}
                          alt={scene.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div
                          className="w-full h-full"
                          style={{
                            background: `linear-gradient(135deg, ${scene.backdropPalette[0]}, ${scene.backdropPalette[1]}, ${scene.backdropPalette[2]})`,
                          }}
                        />
                      )}
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#11100F] text-[#E5BD70] flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="text-[11px] font-semibold text-[#11100F] truncate">
                        {scene.name}
                      </p>
                      <p className="text-[10px] text-[#50382D] line-clamp-2 leading-tight mt-0.5">
                        {scene.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3 ÁREAS PRINCIPAIS DO ESTÚDIO */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* ÁREA 1 — FOTOGRAFIA ORIGINAL */}
            <section className="xl:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#FAF5EF] pb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C49343]">
                    Área 1
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#11100F]">
                    Fotografia Original
                  </h3>
                </div>
                <Upload className="w-4 h-4 text-[#C49343]" />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {!uploadedPhoto ? (
                <div className="border-2 border-dashed border-[#EBD5C1] rounded-xl p-6 text-center space-y-3 bg-[#FAF5EF]/60">
                  <div className="w-11 h-11 rounded-full bg-white border border-[#EBD5C1] mx-auto flex items-center justify-center">
                    <ImagePlus className="w-5 h-5 text-[#C49343]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#11100F]">
                      Carregue uma foto real da bijuteria
                    </p>
                    <p className="text-[11px] text-[#50382D]">
                      Aceita fotos de telemóvel em JPG, JPEG, PNG ou WebP até{' '}
                      {quotaSettings.maxImageUploadMb} MB.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
                  >
                    Selecionar Fotografia do Dispositivo
                  </button>
                </div>
              ) : (
                <motion.div
                  key={uploadedPhoto.fileName + uploadedPhoto.sizeBytes}
                  initial={{ opacity: 0, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.32, ease: LUXURY_EASE }}
                  className="space-y-3"
                >
                  <div className="aspect-square w-full rounded-xl overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF]">
                    <img
                      src={uploadedPhoto.dataUrl}
                      alt={uploadedPhoto.fileName}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] text-[11px]">
                    <div className="col-span-2 truncate">
                      <span className="text-[#50382D]">Ficheiro: </span>
                      <span className="font-semibold text-[#11100F]">
                        {uploadedPhoto.fileName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#50382D]">Dimensões: </span>
                      <span className="font-semibold text-[#11100F] tabular-nums">
                        {uploadedPhoto.width} × {uploadedPhoto.height} px
                      </span>
                    </div>
                    <div>
                      <span className="text-[#50382D]">Tamanho: </span>
                      <span className="font-semibold text-[#11100F] tabular-nums">
                        {formatBytesLabel(uploadedPhoto.sizeBytes)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="py-2 px-3 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#C49343]" />
                      <span>Substituir</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveUploadedPhoto}
                      className="py-2 px-3 rounded-lg border border-[#E8BEB4] text-xs font-semibold text-[#7B3B2D] hover:bg-[#FDF1EE] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remover</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Associar Produto do Catálogo */}
              <div className="pt-3 border-t border-[#FAF5EF] space-y-2">
                <label className="block text-[11px] font-semibold text-[#50382D]">
                  Produto do Catálogo Associado (preço real ou sob confirmação)
                </label>
                <select
                  value={linkedProductId}
                  onChange={(e) => setLinkedProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs text-[#11100F]"
                >
                  <option value="">Sem peça associada ({PRICE_PENDING_LABEL})</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.name} ({formatProductPriceLabel(prod)})
                    </option>
                  ))}
                </select>
                {selectedProduct && (
                  <button
                    type="button"
                    onClick={() => void handleLoadProductPhoto()}
                    className="w-full py-2 px-3 rounded-lg border border-[#EBD5C1] text-[11px] font-medium text-[#50382D] hover:bg-[#FAF5EF] transition-colors"
                  >
                    Carregar fotografia atual desta peça no catálogo
                  </button>
                )}

                <div className="pt-2 space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#50382D]">
                    Ou carregar da Biblioteca de Estúdio VASS ({studioPhotoCatalogOptions.vassAssets.length} fotos) / Modelos Reais ({studioPhotoCatalogOptions.modModels.length})
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('vass::')) {
                        const assetId = val.slice('vass::'.length);
                        const asset = studioPhotoCatalogOptions.vassAssets.find(
                          (item) => item.id === assetId,
                        );
                        if (asset) {
                          const matchingProduct = products.find(
                            (p) => p.sku === asset.code || p.imageUrl === asset.url,
                          );
                          setLinkedProductId(matchingProduct?.id ?? '');
                          void loadPhotoFromUrl(asset.url, asset.filename, asset.title);
                        }
                      } else if (val.startsWith('mod::')) {
                        const code = val.slice('mod::'.length);
                        const m = studioPhotoCatalogOptions.modModels.find(
                          (item) => item.modelCode === code,
                        );
                        if (m) {
                          const matchingProduct = products.find(
                            (p) => p.id === m.suggestedProductId || p.imageUrl === m.studioImageUrl,
                          );
                          setLinkedProductId(matchingProduct?.id ?? '');
                          void loadPhotoFromUrl(
                            m.studioImageUrl,
                            `${m.modelCode.toLowerCase()}.jpg`,
                            m.provisionalVisualTitle,
                          );
                        }
                      }
                      e.target.value = '';
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs text-[#11100F]"
                  >
                    <option value="">Selecionar foto da Biblioteca (Preço sob confirmação)...</option>
                    <optgroup
                      label={`Fotos de Estúdio VASS (${studioPhotoCatalogOptions.vassAssets.length} fotos · VASS-001..007)`}
                    >
                      {studioPhotoCatalogOptions.vassAssets.map((asset) => (
                        <option key={asset.id} value={`vass::${asset.id}`}>
                          {asset.label} — {PRICE_PENDING_LABEL}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup
                      label={`Modelos Reais Fotografados (${studioPhotoCatalogOptions.modModels.length} modelos · MOD-01..07)`}
                    >
                      {studioPhotoCatalogOptions.modModels.map((m) => (
                        <option key={m.modelCode} value={`mod::${m.modelCode}`}>
                          {m.modelCode} — {m.provisionalVisualTitle} — {PRICE_PENDING_LABEL}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>
            </section>

            {/* ÁREA 2 — EDIÇÃO E PERSONALIZAÇÃO (FASES A, B, C) */}
            <section className="xl:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#FAF5EF] pb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C49343]">
                    Área 2
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#11100F]">
                    Edição &amp; Direção Artística IA
                  </h3>
                </div>
                <Sparkles className="w-4 h-4 text-[#C49343]" />
              </div>

              {/* FASE A: Análise Visão Multi-Provider Gratuita */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#11100F]">
                    Fase A &amp; B — Análise da Peça e Direção
                  </span>
                  <span className="text-[10px] text-[#50382D] truncate">
                    Requesty → OVH → Gemini → Z.ai → Groq → OpenRouter
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!uploadedPhoto || analyzing || monthlyQuotaExhausted || Boolean(quotaError)}
                  onClick={() => void handleRunAnalysis()}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <Eye className="w-4 h-4 text-[#E5BD70]" />
                  <span>
                    {monthlyQuotaExhausted
                      ? 'Quota mensal esgotada (sem fallback pago)'
                      : analyzing
                        ? 'A analisar peça original...'
                        : analysis
                          ? 'Reanalisar Fotografia (Fase A/B)'
                          : 'Analisar Peça (Fase A/B)'}
                  </span>
                </button>
              </div>

              {analyzing && (
                <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#11100F]">
                    <span>A analisar bijuteria (cadeia gratuita Vision)...</span>
                    <span className="text-[#C49343] font-semibold">Fase A/B</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EBD5C1]/60 overflow-hidden">
                    <div className="h-full w-2/5 rounded-full bg-[#C49343] vass-indeterminate-sweep" />
                  </div>
                </div>
              )}

              {analysis && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: LUXURY_EASE }}
                  className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#11100F]">{analysis.jewelryType}</p>
                    <span className="text-[10px] text-[#50382D] truncate">
                      {analysis.providerId} · {analysis.modelId}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1 text-[11px] text-[#50382D]">
                    <p>
                      <strong className="text-[#11100F]">Cores:</strong>{' '}
                      {analysis.colors.join(', ')}
                    </p>
                    <p>
                      <strong className="text-[#11100F]">Formato:</strong> {analysis.shape}
                    </p>
                    <p>
                      <strong className="text-[#11100F]">Materiais:</strong>{' '}
                      {analysis.apparentMaterials.join(', ')}
                    </p>
                    <p>
                      <strong className="text-[#11100F]">Detalhes:</strong>{' '}
                      {analysis.decorativeElements.join(', ')}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#EBD5C1]">
                    <p className="text-[10px] uppercase tracking-[0.15em] font-semibold text-[#C49343] mb-1">
                      Itens a Preservar Obrigatoriamente
                    </p>
                    <ul className="space-y-1 text-[11px] text-[#11100F]">
                      {analysis.preservationChecklist.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#1F6A3C] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              )}

              {/* Fase B: Instruções editáveis + Regra Absoluta */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#11100F]">
                  Instrução de Direção Artística (Fase B)
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={artisticDirection}
                  onChange={(e) => setArtisticDirection(e.target.value)}
                  placeholder={`Ex.: Enquadramento macro no cenário ${selectedScene.name}, sombra de contacto suave à direita, mantendo todo o brilho dourado original...`}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs text-[#11100F]"
                />
                <div className="flex items-start gap-1.5 text-[11px] text-[#50382D] bg-[#FAF5EF] p-2.5 rounded-lg border border-[#EBD5C1]">
                  <Lock className="w-3.5 h-3.5 text-[#C49343] shrink-0 mt-0.5" />
                  <span>
                    Proteção automática ativa: o prompt interno proíbe redesenhar, alterar pedras,
                    mudar cores ou adicionar texto à bijuteria.
                  </span>
                </div>
              </div>

              {/* Seletor de Provider e Modelo para Fase C */}
              <div className="space-y-2 pt-2 border-t border-[#FAF5EF]">
                <label className="block text-xs font-semibold text-[#11100F]">
                  Provider &amp; Modelo de Edição (Fase C)
                </label>
                <select
                  value={selectedProviderKey}
                  onChange={(e) => setSelectedProviderKey(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs text-[#11100F]"
                >
                  <option value="auto::free-edit-chain">
                    Automático Gratuito (Pixelcut → Pollinations → WaveSpeed → PiAPI → AI Horde → HF)
                  </option>
                  {selectableProviders.map((cap) => {
                    const key = `${cap.providerId}::${cap.modelId}`;
                    const statusLabel = getAvailabilityBadge(cap).label;
                    return (
                      <option key={key} value={key}>
                        {cap.providerLabel} — {cap.modelLabel} [{statusLabel}]
                      </option>
                    );
                  })}
                </select>

                <label className="flex items-start gap-2 text-[11px] text-[#50382D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAutoChainSelected ? true : autoFallbackEnabled}
                    disabled={isAutoChainSelected}
                    onChange={(e) => setAutoFallbackEnabled(e.target.checked)}
                    className="accent-[#C49343] mt-0.5"
                  />
                  <span>
                    Fallback automático apenas entre provedores gratuitos em 402/403/429/5xx (nunca
                    para pagos).
                  </span>
                </label>

                {!quotaSettings.allowPaidProviders && (
                  <p className="text-[11px] text-[#8B5A12]">
                    Modelos pagos por uso estão ocultos e bloqueados — sem plano pago.
                  </p>
                )}

                {isAutoChainSelected ? (
                  <div className="p-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-[11px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#11100F]">
                        Cadeia Gratuita de Edição de Fundo
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                          hasAnyReadyEditProvider
                            ? 'text-[#1F6A3C] bg-[#ECF8F0] border-[#BCE3C8]'
                            : 'text-[#7B3B2D] bg-[#FDF1EE] border-[#E8BEB4]'
                        }`}
                      >
                        {hasAnyReadyEditProvider ? 'Disponível' : 'Sem provedor ativo'}
                      </span>
                    </div>
                    <p className="text-[#50382D]">
                      Ordem: Pixelcut (5/dia) → Pollinations Kontext/Klein (20/dia) → WaveSpeed
                      (5/dia) → PiAPI (5/dia) → AI Horde (Open RAIL-M/++-M, 40/dia) → Hugging Face
                      (FLUX.1-Kontext-dev). Saltará automaticamente chaves em falta, 402/403/429 ou
                      tetos diários.
                    </p>
                  </div>
                ) : (
                  selectedProvider && (
                    <div className="p-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#11100F]">
                          {selectedProvider.modelLabel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getAvailabilityBadge(selectedProvider).toneClass}`}
                        >
                          {getAvailabilityBadge(selectedProvider).label}
                        </span>
                      </div>
                      <p className="text-[#50382D]">{selectedProvider.verifiedStatusNote}</p>
                      <p className="text-[#50382D]">
                        <strong>Custo:</strong> {selectedProvider.pricingNote}
                      </p>
                      {selectedProvider.finiteCreditsWarning && (
                        <p className="text-[#8B5A12] font-medium">
                          {selectedProvider.finiteCreditsWarning}
                        </p>
                      )}
                    </div>
                  )
                )}

                <button
                  type="button"
                  disabled={
                    !uploadedPhoto ||
                    editingImage ||
                    (isAutoChainSelected
                      ? !hasAnyReadyEditProvider
                      : !selectedProvider ||
                        (selectedProvider.availability !== 'ready' && !autoFallbackEnabled)) ||
                    monthlyQuotaExhausted ||
                    Boolean(quotaError)
                  }
                  onClick={() => void handleRunEdit()}
                  className="w-full py-3 px-4 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>
                    {monthlyQuotaExhausted
                      ? 'Quota mensal esgotada (sem fallback pago)'
                      : editingImage
                        ? 'A editar cenário preservando a peça...'
                        : 'Aplicar Cenário com IA (Fase C)'}
                  </span>
                </button>
              </div>
            </section>

            {/* ÁREA 3 — PRÉ-VISUALIZAÇÃO, VALIDAÇÃO (FASE D) E APROVAÇÃO (FASE E) */}
            <section className="xl:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#FAF5EF] pb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C49343]">
                    Área 3
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#11100F]">
                    Validação &amp; Aprovação (D–E)
                  </h3>
                </div>
                <ShieldCheck className="w-4 h-4 text-[#C49343]" />
              </div>

              {editError && (
                <div className="p-3.5 rounded-xl bg-[#FDF1EE] border border-[#E8BEB4] text-xs text-[#7B3B2D] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>A operação não foi executada</span>
                  </div>
                  <p>{editError}</p>
                </div>
              )}

              {editingImage ? (
                <div className="p-5 rounded-xl bg-[#FAF5EF] border border-[#C49343]/50 space-y-4">
                  <div className="aspect-square w-full rounded-xl bg-[#EBD5C1]/35 vass-shimmer border border-[#EBD5C1]" />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#11100F]">
                      <span>Fase C — A processar edição editorial...</span>
                      <span className="text-[#C49343]">Em curso</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EBD5C1]/60 overflow-hidden">
                      <div className="h-full w-2/5 rounded-full bg-[#C49343] vass-indeterminate-sweep" />
                    </div>
                    <p className="text-[11px] text-[#50382D]">
                      A integrar a bijuteria original no cenário selecionado preservando formato,
                      cores e detalhes.
                    </p>
                  </div>
                </div>
              ) : !editedResultUrl ? (
                <div className="p-6 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] text-center space-y-2.5">
                  <p className="text-xs font-semibold text-[#11100F]">
                    Aguardando edição na Fase C
                  </p>
                  <p className="text-[11px] text-[#50382D]">
                    Quando o modelo concluir a edição, poderá comparar a fotografia original e o
                    resultado lado a lado antes de aprovar.
                  </p>
                </div>
              ) : (
                <motion.div
                  key={editedResultUrl}
                  initial={{ opacity: 0, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.36, ease: LUXURY_EASE }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#11100F]">
                      Fase D — Inspeção Lado a Lado
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCompareZoomMode((prev) =>
                          prev === 'side_by_side' ? 'only_result' : 'side_by_side',
                        )
                      }
                      className="text-[11px] font-semibold text-[#C49343] hover:text-[#50382D] transition-colors"
                    >
                      {compareZoomMode === 'side_by_side' ? 'Ampliar Resultado' : 'Ver Lado a Lado'}
                    </button>
                  </div>

                  <AnimatePresence mode="wait">
                    {compareZoomMode === 'side_by_side' ? (
                      <motion.div
                        key="compare-side-by-side"
                        variants={tabPanelTransition}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className="grid grid-cols-2 gap-2.5"
                      >
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#50382D]">
                            Original
                          </p>
                          <div className="aspect-square rounded-xl overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF]">
                            {uploadedPhoto && (
                              <img
                                src={uploadedPhoto.dataUrl}
                                alt="Peça original"
                                className="w-full h-full object-contain"
                              />
                            )}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#C49343]">
                            Resultado IA
                          </p>
                          <div className="aspect-square rounded-xl overflow-hidden border-2 border-[#C49343] bg-[#FAF5EF]">
                            <img
                              src={editedResultUrl}
                              alt="Resultado comercial"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="compare-only-result"
                        variants={tabPanelTransition}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className="aspect-square rounded-xl overflow-hidden border-2 border-[#C49343] bg-[#FAF5EF]"
                      >
                        <img
                          src={editedResultUrl}
                          alt="Resultado ampliado"
                          className="w-full h-full object-contain"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {editResultNote && (
                    <p className="text-[11px] text-[#50382D] bg-[#FAF5EF] p-2.5 rounded-lg border border-[#EBD5C1]">
                      {editResultNote}
                    </p>
                  )}

                  {/* Fase E — Decisão explícita da proprietária */}
                  <div className="space-y-2 pt-2 border-t border-[#FAF5EF]">
                    <p className="text-[11px] font-semibold text-[#11100F]">
                      Fase E — Decisão da Proprietária:
                    </p>
                    <button
                      type="button"
                      onClick={handleApproveResult}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#1F6A3C] text-white text-xs font-semibold hover:bg-[#17512E] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Aprovar e Levar para Exportação</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={associatingProduct || !selectedProduct || !editedResultUrl}
                        onClick={() =>
                          editedResultUrl && void handleAssociateApprovedToProduct(editedResultUrl, true)
                        }
                        className="py-2.5 px-3 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5 text-[#E5BD70]" />
                        <span>{associatingProduct ? 'A aplicar...' : 'Definir Principal'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={associatingProduct || !selectedProduct || !editedResultUrl}
                        onClick={() =>
                          editedResultUrl && void handleAssociateApprovedToProduct(editedResultUrl, false)
                        }
                        className="py-2.5 px-3 rounded-lg border border-[#11100F] text-[#11100F] text-[11px] font-semibold hover:bg-[#FAF5EF] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5 text-[#C49343]" />
                        <span>Foto Secundária</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleDiscardResult}
                      className="w-full py-2 px-4 rounded-lg border border-[#E8BEB4] text-[#7B3B2D] text-xs font-semibold hover:bg-[#FDF1EE] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Descartar Resultado</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {approvedStudioImageUrl && (
                <div className="p-3 rounded-xl bg-[#ECF8F0] border border-[#BCE3C8] text-xs text-[#1F6A3C] flex items-center justify-between gap-2">
                  <span className="font-medium">Última arte aprovada pronta no compositor.</span>
                  <button
                    type="button"
                    onClick={() => setSubTab('compositor')}
                    className="font-semibold underline whitespace-nowrap"
                  >
                    Abrir
                  </button>
                </div>
              )}
            </section>
          </div>
          </motion.div>
        )}

        {/* SUB-ABA 2: COMPOSITOR EDITORIAL COM TIPOGRAFIA REAL & EXPORTAÇÃO */}
        {subTab === 'compositor' && (
          <motion.div
            key="studio-tab-compositor"
            variants={tabPanelTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-8"
          >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Controlos do Compositor */}
            <div className="lg:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#11100F]">
                  Personalização &amp; Formato
                </h3>
                <p className="text-xs text-[#50382D]">
                  A marca VASS-ACESSÓRIOS e o preço em Kz são aplicados com tipografia nítida do
                  sistema, nunca desenhados por IA.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Peça do Catálogo (Preço real ou sob confirmação)
                </label>
                <select
                  value={linkedProductId}
                  onChange={(e) => setLinkedProductId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                >
                  <option value="">Sem peça associada — {PRICE_PENDING_LABEL}</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.name} — {formatProductPriceLabel(prod)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Formato de Exportação
                </label>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as CampaignFormat)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                >
                  {STUDIO_EXPORT_FORMATS.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label} ({fmt.width}×{fmt.height})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                {approvedStudioImageUrl && (
                  <button
                    type="button"
                    onClick={() => setApprovedStudioImageUrl(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#EBD5C1] text-[11px] font-medium text-[#50382D] hover:bg-[#FAF5EF]"
                  >
                    Usar foto original / cenário
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Tom do Texto (Requesty → OVH → Gemini → Z.ai → Groq → OpenRouter)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                />
              </div>

              <button
                type="button"
                disabled={
                  generatingCopy || !selectedProduct || monthlyQuotaExhausted || Boolean(quotaError)
                }
                onClick={() => void handleGenerateCopy()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <TypeIcon className="w-4 h-4 text-[#E5BD70]" />
                <span>
                  {monthlyQuotaExhausted
                    ? 'Quota mensal esgotada'
                    : generatingCopy
                      ? 'A escrever copy gratuita...'
                      : 'Gerar Título & Legenda'}
                </span>
              </button>

              <div className="space-y-2 pt-2 border-t border-[#FAF5EF]">
                <label
                  className={`flex items-start gap-2 text-xs ${
                    selectedProductPricePending
                      ? 'text-[#8C837C] cursor-not-allowed'
                      : 'text-[#11100F] cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={includePrice && !selectedProductPricePending}
                    disabled={selectedProductPricePending}
                    onChange={(e) => setIncludePrice(e.target.checked)}
                    className="accent-[#C49343] mt-0.5 disabled:opacity-50"
                  />
                  <span>
                    <span className="block">Mostrar preço real em Kz no cartaz</span>
                    {selectedProductPricePending && (
                      <span className="block text-[10px] text-[#8B5A12]">
                        {PRICE_PENDING_LABEL} — desativado até existir preço confirmado &gt; 0 Kz.
                      </span>
                    )}
                  </span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#11100F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={darkAccentFrame}
                    onChange={(e) => setDarkAccentFrame(e.target.checked)}
                    className="accent-[#C49343]"
                  />
                  <span>Moldura editorial escura (Royal Black)</span>
                </label>
              </div>
            </div>

            {/* Pré-visualização ao Vivo */}
            <div className="lg:col-span-4 flex flex-col items-center space-y-3">
              <div className="w-full bg-white border border-[#EBD5C1] rounded-2xl p-4 flex items-center justify-center min-h-[380px]">
                <canvas
                  ref={canvasRef}
                  className="max-w-full max-h-[520px] h-auto rounded-lg shadow-sm"
                />
              </div>
              <p className="text-[11px] text-[#50382D] tabular-nums">
                {getExportFormatMeta(exportFormat).width} × {getExportFormatMeta(exportFormat).height} px ·
                Uso promocional exclusivo
              </p>
            </div>

            {/* Textos & Exportação */}
            <div className="lg:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Título no Cartaz
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Legenda para Instagram / Facebook / WhatsApp
                </label>
                <textarea
                  rows={5}
                  maxLength={600}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                />
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  className="w-full py-3 px-4 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Descarregar PNG Final</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(`${headline}\n\n${caption}`);
                      pushToast({ type: 'success', title: 'Legenda copiada para a área de transferência' });
                    }}
                    className="py-2.5 px-3 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Legenda</span>
                  </button>

                  <a
                    href={buildWhatsAppContactUrl(`${headline}\n\n${caption}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
                <p className="text-[11px] text-[#50382D] bg-[#FAF5EF] border border-[#EBD5C1] rounded-lg px-3 py-2 leading-relaxed">
                  Partilha manual: descarregue o PNG em <strong className="text-[#11100F]">1:1</strong>,{' '}
                  <strong className="text-[#11100F]">4:5</strong> ou{' '}
                  <strong className="text-[#11100F]">9:16</strong>, copie a legenda acima e
                  publique manualmente no WhatsApp Status, Instagram ou Facebook sem envios
                  automáticos.
                </p>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={savingCampaign || !selectedProduct}
                    onClick={() => void handleSaveCampaign(false)}
                    className="w-full py-2.5 px-4 rounded-lg border border-[#11100F] text-[#11100F] text-xs font-semibold hover:bg-[#FAF5EF] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {savingCampaign ? 'A gravar...' : 'Guardar como Rascunho Privado'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={savingCampaign || !selectedProduct}
                    onClick={() => void handleSaveCampaign(true)}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#E5BD70]" />
                    <span>
                      {savingCampaign ? 'A aprovar...' : 'Aprovar Material na Biblioteca'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {savedCampaigns.length > 0 && (
            <section className="space-y-4 pt-4 border-t border-[#EBD5C1]">
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Arquivo Editorial de Campanhas ({savedCampaigns.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {savedCampaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="bg-white border border-[#EBD5C1] rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <img
                        src={camp.imageUrl}
                        alt={camp.title}
                        className="w-full aspect-square object-cover"
                      />
                      <div className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-semibold text-[#C49343] truncate">
                            {camp.productName}
                          </span>
                          <span
                            className={`font-semibold ${
                              camp.status === 'approved' ? 'text-[#16A34A]' : 'text-[#8B5A12]'
                            }`}
                          >
                            {camp.status === 'approved' ? 'Aprovado' : 'Rascunho'}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#11100F] line-clamp-2">
                          {camp.headline}
                        </p>
                      </div>
                    </div>
                    {camp.status !== 'approved' && (
                      <div className="px-3.5 pb-3.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await approveCampaignAdmin({
                              campaignId: camp.id,
                              status: 'approved',
                            });
                            void loadStudioMeta();
                          }}
                          className="w-full py-1.5 rounded-lg border border-[#16A34A] text-[11px] font-semibold text-[#16A34A] hover:bg-[#ECF8F0]"
                        >
                          Aprovar Material
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
          </motion.div>
        )}

        {/* SUB-ABA 3: MATRIZ DE CAPACIDADES, TESTES DE LIGAÇÃO & CONTROLO DE CUSTOS */}
        {subTab === 'providers' && (
          <motion.div
            key="studio-tab-providers"
            variants={tabPanelTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-6"
          >
          {/* Painel de Controlo de Custos */}
          <form
            onSubmit={(e) => void handleSaveQuotaConfig(e)}
            className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#FAF5EF] pb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#11100F]">
                  Controlo de Custos &amp; Limites do Estúdio
                </h3>
                <p className="text-xs text-[#50382D]">
                  As chaves de API são configuradas exclusivamente nas variáveis de ambiente do
                  servidor (.env). Nunca são solicitadas nem expostas no navegador.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingQuota}
                className="px-4 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {savingQuota ? 'A gravar...' : 'Guardar Limites'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Limite Mensal de Operações IA
                </label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={quotaSettings.monthlyLimit}
                  onChange={(e) =>
                    setQuotaSettings((prev) => ({
                      ...prev,
                      monthlyLimit: Math.max(1, Number(e.target.value) || 60),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Tamanho Máximo de Upload (MB)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={quotaSettings.maxImageUploadMb}
                  onChange={(e) =>
                    setQuotaSettings((prev) => ({
                      ...prev,
                      maxImageUploadMb: Math.max(1, Math.min(10, Number(e.target.value) || 5)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
                />
              </div>

              <div className="flex items-center pt-5">
                <label className="flex items-start gap-2.5 text-xs text-[#11100F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quotaSettings.allowPaidProviders}
                    onChange={(e) =>
                      setQuotaSettings((prev) => ({
                        ...prev,
                        allowPaidProviders: e.target.checked,
                      }))
                    }
                    className="accent-[#C49343] mt-0.5"
                  />
                  <span>
                    <strong className="block">Autorizar providers/modelos pagos</strong>
                    <span className="text-[11px] text-[#50382D]">
                      Desativado por omissão para impedir cobranças automáticas.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </form>

          {/* Cadeias de Fallback Gratuito */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#11100F]">
              Ordem de Fallback Gratuito (Zero Custo · Sem Fallback Pago)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
                <p className="font-semibold text-[#11100F]">Visão (Fase A/B)</p>
                <p className="text-[#50382D]">
                  Requesty (<code className="text-[10px]">gemma-4-31b-it</code>) → OVH (
                  <code className="text-[10px]">qwen3-vl-30b-a3b</code>, anónimo 2/min) → Gemini (
                  <code className="text-[10px]">gemini-3.5-flash-lite</code>) → Z.ai (
                  <code className="text-[10px]">glm-4.6v-flash</code>) → Groq → OpenRouter
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
                <p className="font-semibold text-[#11100F]">Copy / Texto (Compositor)</p>
                <p className="text-[#50382D]">
                  Requesty (<code className="text-[10px]">gemma-4-31b-it</code>) → OVH (
                  <code className="text-[10px]">Qwen3.5-9B</code>, anónimo 2/min) → Gemini → Z.ai (
                  <code className="text-[10px]">glm-4.7-flash</code>) → Groq → OpenRouter
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
                <p className="font-semibold text-[#11100F]">Edição de Fundo (Fase C)</p>
                <p className="text-[#50382D]">
                  Pixelcut (5/dia) → Pollinations Kontext/Klein (20/dia) → WaveSpeed (5/dia) →
                  PiAPI (5/dia) → AI Horde (Open RAIL-M/++-M) → Hugging Face (
                  <code className="text-[10px]">FLUX.1-Kontext-dev</code>)
                </p>
              </div>
            </div>
          </section>

          {/* Tabela de Capacidades por Provider e Modelo */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#11100F]">
                  Capacidades Verificadas por Provider &amp; Modelo
                </h3>
                <p className="text-xs text-[#50382D]">
                  Testes de ligação de Pixelcut, WaveSpeed, PiAPI, Bria e Clipdrop validam apenas
                  presença/formato (0 créditos); Pollinations usa <code>/account/key</code> (0
                  pollen); Requesty, OVH, Groq, OpenRouter e AI Horde usam endpoints gratuitos sem
                  consumo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadStudioMeta()}
                className="px-3 py-2 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingProviders ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EBD5C1] text-[11px] uppercase tracking-wider text-[#50382D]">
                    <th className="py-2.5 pr-4">Provider / Modelo</th>
                    <th className="py-2.5 px-3">Função</th>
                    <th className="py-2.5 px-3">Uso Diário</th>
                    <th className="py-2.5 px-3">Custo</th>
                    <th className="py-2.5 px-3">Estado</th>
                    <th className="py-2.5 pl-3 text-right">Ligação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FAF5EF]">
                  {providers.map((cap) => {
                    const key = `${cap.providerId}::${cap.modelId}`;
                    const badge = getAvailabilityBadge(cap);
                    const health = healthResults[key];
                    const isPaidBlocked =
                      cap.pricingMode === 'paid_per_use' && !quotaSettings.allowPaidProviders;
                    const isQuotaBlockedNoBilling =
                      cap.availability === 'quota_exhausted' &&
                      /sem billing|sem quota gratuita/i.test(
                        `${cap.pricingNote} ${cap.verifiedStatusNote}`,
                      );
                    const isRowDisabled = isPaidBlocked || isQuotaBlockedNoBilling;
                    return (
                      <tr key={key} className={`align-top ${isRowDisabled ? 'opacity-70' : ''}`}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#11100F]">{cap.modelLabel}</p>
                          <p className="text-[11px] text-[#50382D]">
                            {cap.providerLabel} · <code className="text-[10px]">{cap.modelId}</code>
                          </p>
                          <p className="text-[11px] text-[#50382D] mt-0.5">
                            {isPaidBlocked
                              ? 'Bloqueado — sem plano pago. Este modelo está desativado enquanto pagos estiverem bloqueados.'
                              : cap.verifiedStatusNote}
                          </p>
                          {cap.finiteCreditsWarning && !isPaidBlocked && (
                            <p className="text-[11px] text-[#8B5A12] mt-0.5 font-medium">
                              {cap.finiteCreditsWarning}
                            </p>
                          )}
                          {cap.licenseNote && !isPaidBlocked && (
                            <p className="text-[10px] text-[#50382D] mt-0.5">
                              Licença: {cap.licenseNote}
                            </p>
                          )}
                          {health && (
                            <p
                              className={`text-[11px] mt-1 font-medium ${
                                health.ok ? 'text-[#1F6A3C]' : 'text-[#7B3B2D]'
                              }`}
                            >
                              Teste ({health.durationMs} ms): {health.message}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">{getModalityLabel(cap)}</td>
                        <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                          {typeof cap.dailyLimit === 'number'
                            ? `${cap.dailyUsed ?? 0} / ${cap.dailyLimit}`
                            : 'Limite mensal'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {getPricingLabel(cap.pricingMode)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${badge.toneClass}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={
                              testingHealthKey === key ||
                              isRowDisabled ||
                              monthlyQuotaExhausted ||
                              !quotaAvailable ||
                              Boolean(quotaError)
                            }
                            onClick={() => void handleTestHealth(cap)}
                            className="px-3 py-1.5 rounded-lg border border-[#EBD5C1] text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
                          >
                            {isRowDisabled
                              ? 'Bloqueado'
                              : testingHealthKey === key
                                ? 'A testar...'
                                : 'Testar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Histórico Imutável de Chamadas IA */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#11100F]">
              Registo de Auditoria e Consumo IA ({usageLogs.length})
            </h3>
            {usageLogs.length === 0 ? (
              <p className="text-xs text-[#50382D]">
                Ainda não existem operações registadas no VASS Creative Studio.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EBD5C1] text-[11px] uppercase tracking-wider text-[#50382D]">
                      <th className="py-2 pr-3">Data</th>
                      <th className="py-2 px-3">Fase</th>
                      <th className="py-2 px-3">Provider / Modelo</th>
                      <th className="py-2 px-3">Estado</th>
                      <th className="py-2 px-3 text-right">Duração</th>
                      <th className="py-2 pl-3">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FAF5EF]">
                    {usageLogs.map((log) => (
                      <tr key={log.id} className="align-top">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-[#50382D] tabular-nums">
                          {formatFirestoreTimestamp(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-[#11100F]">
                          {log.phase}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#50382D]">
                          {log.providerId} · {log.modelId}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              log.status === 'success'
                                ? 'text-[#1F6A3C]'
                                : log.status === 'blocked_cost_control'
                                  ? 'text-[#8B5A12]'
                                  : 'text-[#7B3B2D]'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-[#50382D]">
                          {log.durationMs} ms
                        </td>
                        <td className="py-2.5 pl-3 text-[#50382D]">
                          {log.errorMessage ? `${log.note} (${log.errorMessage})` : log.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
