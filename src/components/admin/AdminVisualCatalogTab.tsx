import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  EyeOff,
  Link2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  CATALOG_COMPOSITION_STYLES,
  REAL_EARRING_MODELS,
  REAL_EARRING_PHOTOS,
  type RealEarringModel,
  type RealEarringPhotoRecord,
} from '../../config/realProductCatalog';
import { useToast } from '../../contexts/ToastContext';
import {
  associateApprovedImageToProductAdmin,
  deleteBrandAssetAdmin,
  fetchBrandAssetsAdmin,
  removeImageFromProductGalleryAdmin,
  updateBrandAssetStatusAdmin,
  upsertBrandAssetAdmin,
  upsertProduct,
} from '../../services/boutiqueService';
import { uploadBoutiqueImage } from '../../services/storageService';
import type {
  BrandAsset,
  CatalogCompositionStyle,
  Category,
  Product,
  StorageProvider,
  VisualPipelineStage,
} from '../../types';
import { renderDeterministicCatalogComposition } from '../../utils/catalogComposer';
import { formatFirestoreTimestamp, formatKz } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

export interface StudioHandoffPayload {
  imageUrl: string;
  title: string;
  productId?: string;
  modelCode?: string;
  nonce: number;
}

interface AdminVisualCatalogTabProps {
  categories: Category[];
  products: Product[];
  storageProvider: StorageProvider;
  onReloadCatalog: () => Promise<void>;
  onSendToMarketingStudio: (payload: StudioHandoffPayload) => void;
}

const STAGE_TABS: Array<{ id: VisualPipelineStage; label: string; helper: string }> = [
  {
    id: 'original',
    label: 'Originais',
    helper: 'Fotografias reais sem alteração (inclui as 8 originais anexadas)',
  },
  {
    id: 'edited',
    label: 'Imagens editadas',
    helper: 'Tratamento estúdio WebP, 5 composições editoriais e rascunhos privados',
  },
  {
    id: 'approved',
    label: 'Imagens aprovadas',
    helper: 'Aprovadas pela administração e prontas para associar como principal ou secundária',
  },
  {
    id: 'published',
    label: 'Imagens publicadas',
    helper: 'Ativas na loja pública e ligadas ao catálogo oficial',
  },
];

export function AdminVisualCatalogTab({
  categories,
  products,
  storageProvider,
  onReloadCatalog,
  onSendToMarketingStudio,
}: AdminVisualCatalogTabProps) {
  const { pushToast } = useToast();
  const composerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeStage, setActiveStage] = useState<VisualPipelineStage>('original');
  const [assets, setAssets] = useState<BrandAsset[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Upload de nova fotografia original
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoModelCode, setNewPhotoModelCode] = useState('MOD-NOVO');
  const [uploadingOriginal, setUploadingOriginal] = useState(false);

  // Compositor editorial (5 estilos sobre fotografias reais)
  const [selectedModelCode, setSelectedModelCode] = useState<string>(REAL_EARRING_MODELS[0].modelCode);
  const [selectedStyle, setSelectedStyle] = useState<CatalogCompositionStyle>('editorial_champagne');
  const [composedPreviewUrl, setComposedPreviewUrl] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [savingComposition, setSavingComposition] = useState(false);

  // Comparação Antes vs Depois (Original vs Editada)
  const [comparePhoto, setComparePhoto] = useState<{
    title: string;
    originalUrl: string;
    editedUrl: string;
    subtitle: string;
  } | null>(null);

  // Associação de assets a produtos
  const [targetProductByAsset, setTargetProductByAsset] = useState<Record<string, string>>({});

  // Modal/painel de confirmação comercial de modelo real pela proprietária
  const [confirmingModel, setConfirmingModel] = useState<RealEarringModel | null>(null);
  const [officialName, setOfficialName] = useState('');
  const [officialPriceAoa, setOfficialPriceAoa] = useState('');
  const [officialStock, setOfficialStock] = useState('');
  const [officialMaterial, setOfficialMaterial] = useState('');
  const [officialCategoryId, setOfficialCategoryId] = useState('brincos');
  const [officialDescription, setOfficialDescription] = useState('');
  const [officialSpecialCollection, setOfficialSpecialCollection] = useState('');
  const [officialIsOwnerSuggestion, setOfficialIsOwnerSuggestion] = useState(false);
  const [officialFeatured, setOfficialFeatured] = useState(false);
  const [officialIsNew, setOfficialIsNew] = useState(false);
  const [officialActive, setOfficialActive] = useState(false);
  const [savingConfirmedProduct, setSavingConfirmedProduct] = useState(false);

  const loadAssets = useCallback(async () => {
    setLoadingAssets(true);
    try {
      const list = await fetchBrandAssetsAdmin();
      setAssets(list);
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao carregar catálogo visual',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setLoadingAssets(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const selectedModel = useMemo(
    () =>
      REAL_EARRING_MODELS.find((m) => m.modelCode === selectedModelCode) ??
      REAL_EARRING_MODELS[0],
    [selectedModelCode],
  );

  // Render determinístico dos 5 estilos de composição sempre que muda modelo ou estilo
  useEffect(() => {
    if (activeStage !== 'edited') return;
    const canvas = composerCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    setComposing(true);
    void renderDeterministicCatalogComposition(canvas, {
      sourceImageUrl: selectedModel.studioImageUrl,
      macroImageUrl: selectedModel.macroDetailImageUrl,
      style: selectedStyle,
      width: 1000,
      height: 750,
    }).then((dataUrl) => {
      if (!cancelled) {
        setComposedPreviewUrl(dataUrl);
        setComposing(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeStage, selectedModel, selectedStyle]);

  const stageAssets = useMemo(() => {
    const original = assets.filter((a) => a.pipelineStage === 'original');
    const edited = assets.filter(
      (a) =>
        a.pipelineStage === 'edited' ||
        (!a.pipelineStage && a.status === 'draft'),
    );
    const approved = assets.filter(
      (a) =>
        a.pipelineStage === 'approved' ||
        (!a.pipelineStage && a.status === 'approved' && !a.publishedToStore),
    );
    const published = assets.filter(
      (a) =>
        a.publishedToStore === true ||
        a.pipelineStage === 'published',
    );
    return { original, edited, approved, published };
  }, [assets]);

  const stageCounts = useMemo(
    () => ({
      original: REAL_EARRING_PHOTOS.length + stageAssets.original.length,
      edited: REAL_EARRING_MODELS.length + stageAssets.edited.length,
      approved: stageAssets.approved.length,
      published: stageAssets.published.length,
    }),
    [stageAssets],
  );

  const handleUploadOriginalPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast({ type: 'error', title: 'Imagem até 5 MB apenas.' });
      e.target.value = '';
      return;
    }
    setUploadingOriginal(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Falha ao ler ficheiro.'));
        reader.readAsDataURL(file);
      });
      const uploadedUrl = await uploadBoutiqueImage({
        dataUrl,
        provider: storageProvider,
        prefix: 'original',
      });
      await upsertBrandAssetAdmin({
        title: newPhotoTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        kind: 'product_photo',
        imageUrl: uploadedUrl,
        originalImageUrl: uploadedUrl,
        modelCode: newPhotoModelCode.trim() || 'MOD-NOVO',
        pipelineStage: 'original',
        status: 'draft',
        publishedToStore: false,
        notes: 'Fotografia original carregada na administração (aguarda tratamento/aprovação).',
      });
      setNewPhotoTitle('');
      await loadAssets();
      pushToast({
        type: 'success',
        title: 'Original guardado em Rascunho Privado',
        description: 'A fotografia encontra-se na aba Originais e pronta para edição.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha no carregamento',
        description: error instanceof Error ? error.message : 'Erro ao carregar imagem.',
      });
    } finally {
      setUploadingOriginal(false);
      e.target.value = '';
    }
  };

  const handleSaveComposedStyle = async (approveImmediately: boolean) => {
    if (!composedPreviewUrl) return;
    setSavingComposition(true);
    try {
      const uploadedUrl = await uploadBoutiqueImage({
        dataUrl: composedPreviewUrl,
        provider: storageProvider,
        prefix: `comp-${selectedModel.modelCode.toLowerCase()}`,
      });
      const styleLabel =
        CATALOG_COMPOSITION_STYLES.find((s) => s.id === selectedStyle)?.label ?? selectedStyle;
      await upsertBrandAssetAdmin({
        title: `${selectedModel.provisionalVisualTitle} · ${styleLabel}`,
        kind: 'product_photo',
        imageUrl: uploadedUrl,
        originalImageUrl:
          REAL_EARRING_PHOTOS.find((p) => p.id === selectedModel.primaryPhotoId)?.originalUrl,
        editedImageUrl: uploadedUrl,
        compositionStyle: selectedStyle,
        modelCode: selectedModel.modelCode,
        pipelineStage: approveImmediately ? 'approved' : 'edited',
        status: approveImmediately ? 'approved' : 'draft',
        publishedToStore: false,
        notes: `Composição ${styleLabel} criada preservando integralmente a joia real.`,
      });
      await loadAssets();
      pushToast({
        type: 'success',
        title: approveImmediately
          ? 'Composição aprovada e movida para Imagens aprovadas'
          : 'Composição guardada em Imagens editadas',
      });
      if (approveImmediately) {
        setActiveStage('approved');
      }
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao guardar composição',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setSavingComposition(false);
    }
  };

  const handleRegisterTreatedModelToStage = async (
    model: RealEarringModel,
    targetStage: 'edited' | 'approved',
  ) => {
    setBusyId(model.modelCode);
    try {
      const primaryPhoto = REAL_EARRING_PHOTOS.find((p) => p.id === model.primaryPhotoId);
      await upsertBrandAssetAdmin({
        title: `${model.modelCode} — ${model.provisionalVisualTitle}`,
        kind: 'product_photo',
        imageUrl: model.studioImageUrl,
        originalImageUrl: primaryPhoto?.originalUrl,
        editedImageUrl: model.studioImageUrl,
        compositionStyle: 'editorial_champagne',
        modelCode: model.modelCode,
        pipelineStage: targetStage,
        status: targetStage === 'approved' ? 'approved' : 'draft',
        publishedToStore: false,
        qualityNote: primaryPhoto?.qualityLevel,
        notes: `Imagem tratada WebP (${primaryPhoto?.optimizedWebpSizeKb ?? 40} KB). Dados comerciais: ${model.commercialStatusLabel}.`,
      });
      await loadAssets();
      pushToast({
        type: 'success',
        title:
          targetStage === 'approved'
            ? `${model.modelCode} movido para Imagens aprovadas`
            : `${model.modelCode} guardado em Imagens editadas`,
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao atualizar estado',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAssetStageAction = async (
    asset: BrandAsset,
    nextStage: VisualPipelineStage,
  ) => {
    setBusyId(asset.id);
    try {
      const nextStatus = nextStage === 'approved' || nextStage === 'published' ? 'approved' : 'draft';
      const nextPublished = nextStage === 'published';

      if (asset.publishedToStore && !nextPublished && asset.linkedProductId) {
        const linkedProd = products.find((p) => p.id === asset.linkedProductId);
        if (linkedProd && (linkedProd.galleryUrls?.length ?? 0) > 1) {
          await removeImageFromProductGalleryAdmin({
            productId: linkedProd.id,
            imageUrl: asset.imageUrl,
          }).catch(() => undefined);
        }
      }

      await updateBrandAssetStatusAdmin({
        assetId: asset.id,
        status: nextStatus,
        publishedToStore: nextPublished,
        pipelineStage: nextStage,
        linkedProductId: asset.linkedProductId,
      });
      await Promise.all([loadAssets(), onReloadCatalog()]);
      pushToast({
        type: 'success',
        title:
          nextStage === 'approved'
            ? 'Imagem aprovada'
            : nextStage === 'published'
              ? 'Imagem publicada na loja'
              : 'Movida para Imagens editadas',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha ao atualizar imagem',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAssociateAsset = async (asset: BrandAsset, setAsPrimary: boolean) => {
    const productId =
      targetProductByAsset[asset.id] || asset.linkedProductId || products[0]?.id;
    if (!productId) {
      pushToast({
        type: 'error',
        title: 'Sem produto selecionado',
        description: 'Crie ou selecione um produto oficial primeiro.',
      });
      return;
    }
    setBusyId(asset.id);
    try {
      await associateApprovedImageToProductAdmin({
        productId,
        imageUrl: asset.imageUrl,
        title: asset.title,
        setAsPrimary,
        originalImageUrl: asset.originalImageUrl,
        compositionStyle: asset.compositionStyle,
        modelCode: asset.modelCode,
      });
      await updateBrandAssetStatusAdmin({
        assetId: asset.id,
        status: 'approved',
        publishedToStore: true,
        pipelineStage: 'published',
        isPrimaryProductPhoto: setAsPrimary,
        linkedProductId: productId,
      });
      await Promise.all([loadAssets(), onReloadCatalog()]);
      pushToast({
        type: 'success',
        title: setAsPrimary
          ? 'Associada como imagem principal do produto'
          : 'Adicionada como imagem secundária da galeria',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro na associação ao produto',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAsset = async (asset: BrandAsset) => {
    setBusyId(asset.id);
    try {
      await deleteBrandAssetAdmin(asset.id);
      await loadAssets();
      pushToast({ type: 'info', title: `Asset "${asset.title}" eliminado` });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao eliminar asset',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const openOwnerConfirmationModal = (model: RealEarringModel) => {
    const existing = products.find(
      (p) =>
        p.id === model.suggestedProductId ||
        (p.sku ?? '').trim().toUpperCase() === `VA-${model.modelCode}`.toUpperCase(),
    );
    setConfirmingModel(model);
    setOfficialName(existing ? existing.name : model.provisionalVisualTitle);
    setOfficialPriceAoa(existing && existing.priceAoa > 0 ? String(existing.priceAoa) : '');
    setOfficialStock(existing && (existing.stock > 0 || existing.ownerConfirmed) ? String(existing.stock) : '');
    setOfficialMaterial(existing ? existing.material : '');
    setOfficialCategoryId(existing ? existing.categoryId : model.categoryId);
    setOfficialDescription(existing ? existing.description : model.visualSummary);
    setOfficialSpecialCollection(existing?.specialCollection ?? '');
    setOfficialIsOwnerSuggestion(Boolean(existing?.isOwnerSuggestion));
    setOfficialFeatured(existing ? existing.featured : false);
    setOfficialIsNew(existing ? Boolean(existing.isNew) : false);
    setOfficialActive(existing ? existing.active : false);
  };

  const handleConfirmAndPublishModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingModel) return;

    const parsedPrice = Math.round(Number(officialPriceAoa));
    const parsedStock = Math.round(Number(officialStock));

    if (!officialName.trim()) {
      pushToast({
        type: 'error',
        title: 'Nome oficial obrigatório',
        description: 'Confirme o nome comercial exato desta peça antes de publicar.',
      });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      pushToast({
        type: 'error',
        title: 'Preço em Kz inválido',
        description: 'Introduza o preço real em Kz confirmado pela proprietária.',
      });
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || officialStock.trim() === '') {
      pushToast({
        type: 'error',
        title: 'Stock em falta',
        description: 'Confirme a quantidade real disponível em stock (0 ou superior).',
      });
      return;
    }
    if (!officialMaterial.trim()) {
      pushToast({
        type: 'error',
        title: 'Material obrigatório',
        description: 'Indique o material confirmado pela proprietária.',
      });
      return;
    }

    setSavingConfirmedProduct(true);
    try {
      const cat = categories.find((c) => c.id === officialCategoryId);
      const gallery = Array.from(
        new Set(
          [
            confirmingModel.studioImageUrl,
            confirmingModel.alternateStudioImageUrl,
            confirmingModel.macroDetailImageUrl,
          ].filter((u): u is string => Boolean(u)),
        ),
      );
      const productId = await upsertProduct({
        id: confirmingModel.suggestedProductId,
        sku: `VA-${confirmingModel.modelCode}`,
        name: officialName.trim(),
        categoryId: officialCategoryId,
        categoryName: cat?.name ?? confirmingModel.categoryName,
        description: officialDescription.trim() || confirmingModel.visualSummary,
        priceAoa: parsedPrice,
        stock: parsedStock,
        imageUrl: confirmingModel.studioImageUrl,
        galleryUrls: gallery,
        featured: officialFeatured,
        isNew: officialIsNew,
        isOwnerSuggestion: officialIsOwnerSuggestion,
        specialCollection: officialSpecialCollection.trim() || undefined,
        ownerConfirmed: true,
        active: officialActive,
        material: officialMaterial.trim(),
      });

      const primaryPhoto = REAL_EARRING_PHOTOS.find((p) => p.id === confirmingModel.primaryPhotoId);
      await upsertBrandAssetAdmin({
        id: `published-${confirmingModel.modelCode.toLowerCase()}`,
        title: `${officialName.trim()} (${confirmingModel.modelCode})`,
        kind: 'product_photo',
        imageUrl: confirmingModel.studioImageUrl,
        originalImageUrl: primaryPhoto?.originalUrl,
        editedImageUrl: confirmingModel.studioImageUrl,
        compositionStyle: 'editorial_champagne',
        modelCode: confirmingModel.modelCode,
        isPrimaryProductPhoto: true,
        pipelineStage: officialActive ? 'published' : 'approved',
        status: 'approved',
        publishedToStore: officialActive,
        linkedProductId: productId,
        notes: `Confirmado pela proprietária · ${formatKz(parsedPrice)} · ${parsedStock} un.`,
      });

      await Promise.all([onReloadCatalog(), loadAssets()]);
      setConfirmingModel(null);
      pushToast({
        type: 'success',
        title: 'Peça confirmada e publicada no catálogo',
        description: `${officialName.trim()} (${formatKz(parsedPrice)}) está agora sincronizada.`,
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao confirmar produto',
        description: error instanceof Error ? error.message : 'Erro ao gravar produto.',
      });
    } finally {
      setSavingConfirmedProduct(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Cabeçalho & Auditoria Oficial das 8 Fotos Reais */}
      <section className="bg-[#11100F] text-white rounded-2xl p-6 sm:p-8 border border-[#C49343]/30 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#E5BD70] font-semibold">
              Curadoria Fotográfica Real · VASS-ACESSÓRIOS
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
              GESTÃO DO CATÁLOGO VISUAL
            </h2>
            <p className="text-sm text-[#EBD5C1]">
              Fluxo rigoroso para fotografias reais das peças: preservação integral das originais,
              tratamento editorial em estúdio champagne, comparação Antes/Depois e publicação
              controlada após confirmação comercial da proprietária.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0 text-center">
            <div className="px-4 py-3 rounded-xl bg-white/5 border border-white/10">
              <p className="font-display text-2xl font-semibold text-[#E5BD70] tabular-nums">
                {REAL_EARRING_PHOTOS.length}
              </p>
              <p className="text-[11px] text-[#EBD5C1]">Fotos reais</p>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white/5 border border-white/10">
              <p className="font-display text-2xl font-semibold text-white tabular-nums">
                {REAL_EARRING_MODELS.length}
              </p>
              <p className="text-[11px] text-[#EBD5C1]">Modelos únicos</p>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white/5 border border-white/10">
              <p className="font-display text-2xl font-semibold text-white tabular-nums">1</p>
              <p className="text-[11px] text-[#EBD5C1]">Duplicado ângulo</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white/5 border border-[#C49343]/30 px-4 py-3 text-xs text-[#EBD5C1] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#E5BD70] shrink-0 mt-0.5" />
          <p>
            <strong className="text-white">Integridade comercial e visual ativa:</strong> Nenhuma
            peça real recebe preço em Kz, stock ou material inventado. Os 7 modelos reais aguardam
            confirmação explícita da proprietária antes de entrarem em venda direta na loja.
          </p>
        </div>
      </section>

      {/* Navegação dos 4 Estados Separados */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STAGE_TABS.map((tab) => {
          const active = activeStage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveStage(tab.id)}
              className={`text-left p-4 rounded-xl border transition-all ${
                active
                  ? 'bg-[#11100F] text-white border-[#11100F] shadow-sm'
                  : 'bg-white text-[#11100F] border-[#EBD5C1] hover:border-[#C49343]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-semibold">{tab.label}</span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    active ? 'text-[#E5BD70]' : 'text-[#C49343]'
                  }`}
                >
                  {stageCounts[tab.id]}
                </span>
              </div>
              <p
                className={`text-[11px] mt-1 leading-snug ${
                  active ? 'text-[#EBD5C1]' : 'text-[#50382D]'
                }`}
              >
                {tab.helper}
              </p>
            </button>
          );
        })}
      </div>

      {/* ABA 1: ORIGINAIS */}
      {activeStage === 'original' && (
        <div className="space-y-8">
          {/* Upload de novo original */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Adicionar Nova Fotografia Original
              </h3>
              <p className="text-xs text-[#50382D]">
                O ficheiro original fica protegido e separado antes de qualquer edição ou
                publicação.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                maxLength={80}
                value={newPhotoTitle}
                onChange={(e) => setNewPhotoTitle(e.target.value)}
                placeholder="Referência visual (ex.: Brincos Pérola)"
                className="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
              />
              <input
                type="text"
                maxLength={20}
                value={newPhotoModelCode}
                onChange={(e) => setNewPhotoModelCode(e.target.value)}
                placeholder="MOD-08"
                className="w-24 px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-mono uppercase"
              />
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#E5BD70]" />
                <span>{uploadingOriginal ? 'A carregar...' : 'Upload Original'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleUploadOriginalPhoto(e)}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          {/* Grelha das 8 Fotografias Originais Reais */}
          <section className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#11100F]">
                8 Fotografias Reais Anexadas (Originais Intocados)
              </h3>
              <p className="text-xs text-[#50382D]">
                Auditoria individual: 7 modelos únicos identificados + 1 ângulo duplicado (
                <code className="text-[#11100F]">WA0001</code> associado a{' '}
                <code className="text-[#11100F]">WA0009(1)</code>).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              {REAL_EARRING_PHOTOS.map((photo: RealEarringPhotoRecord) => {
                const relatedModel = REAL_EARRING_MODELS.find(
                  (m) => m.modelCode === photo.modelCode,
                );
                return (
                  <article
                    key={photo.id}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-3/4 bg-[#FAF5EF] overflow-hidden relative">
                        <img
                          src={photo.originalUrl}
                          alt={photo.provisionalVisualLabel}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="p-4 space-y-2">
                        <p className="text-[11px] text-[#50382D] flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#11100F]">
                            {photo.modelCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{photo.dimensionsLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{photo.originalSizeKb} KB</span>
                        </p>

                        <h4 className="font-display text-base font-semibold text-[#11100F] leading-snug">
                          {photo.provisionalVisualLabel}
                        </h4>

                        <p className="text-[11px] text-[#50382D] font-mono truncate">
                          {photo.originalFilename}
                        </p>

                        <p className="text-[11px] text-[#50382D] leading-relaxed">
                          {photo.viewRole === 'duplicate_angle'
                            ? photo.duplicateReason
                            : photo.observedTraits[0]}
                        </p>

                        <p className="text-[11px] font-medium text-[#8B5A12]">
                          {photo.viewRole === 'duplicate_angle'
                            ? 'Ângulo duplicado · Associar como foto secundária'
                            : 'Comercial: pendente para confirmação da proprietária'}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 pt-0 space-y-2">
                      <button
                        type="button"
                        onClick={() =>
                          setComparePhoto({
                            title: photo.provisionalVisualLabel,
                            originalUrl: photo.originalUrl,
                            editedUrl: photo.editedStudioUrl,
                            subtitle: `${photo.modelCode} · Original (${photo.originalSizeKb} KB) vs Estúdio WebP (${photo.optimizedWebpSizeKb} KB)`,
                          })
                        }
                        className="w-full py-2 px-3 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#C49343]" />
                        <span>Comparar Original vs Editada</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedModelCode(photo.modelCode);
                            setActiveStage('edited');
                          }}
                          className="py-2 px-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-[11px] font-semibold text-[#11100F] hover:border-[#C49343]"
                        >
                          Estilos A–E
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToMarketingStudio({
                              imageUrl: photo.editedStudioUrl,
                              title: photo.provisionalVisualLabel,
                              productId: relatedModel?.suggestedProductId,
                              modelCode: photo.modelCode,
                              nonce: Date.now(),
                            })
                          }
                          className="py-2 px-2.5 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D] inline-flex items-center justify-center gap-1"
                        >
                          <Sparkles className="w-3 h-3 text-[#E5BD70]" />
                          <span>Studio IA</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Originais adicionais carregados no Firestore */}
          {stageAssets.original.length > 0 && (
            <section className="space-y-4 pt-4 border-t border-[#EBD5C1]">
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Originais Carregados Manualmente ({stageAssets.original.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                {stageAssets.original.map((asset) => (
                  <article
                    key={asset.id}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                        <SafeImage
                          src={asset.imageUrl}
                          alt={asset.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-1">
                        <p className="text-[11px] text-[#C49343] font-semibold">
                          {asset.modelCode || 'Original'} · {formatFirestoreTimestamp(asset.updatedAt)}
                        </p>
                        <h4 className="text-sm font-semibold text-[#11100F] truncate">
                          {asset.title}
                        </h4>
                      </div>
                    </div>
                    <div className="p-4 pt-0 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleAssetStageAction(asset, 'edited')}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D]"
                      >
                        Mover p/ Edição
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSendToMarketingStudio({
                            imageUrl: asset.imageUrl,
                            title: asset.title,
                            productId: asset.linkedProductId,
                            modelCode: asset.modelCode,
                            nonce: Date.now(),
                          })
                        }
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-[#FAF5EF]"
                        title="Enviar para Marketing Studio IA"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C49343]" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleDeleteAsset(asset)}
                        className="p-2 rounded-lg border border-[#E8BEB4] text-[#7B3B2D] hover:bg-[#FDF1EE]"
                        aria-label={`Eliminar ${asset.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ABA 2: IMAGENS EDITADAS & COMPOSITOR DE 5 ESTILOS */}
      {activeStage === 'edited' && (
        <div className="space-y-10">
          {/* Compositor Editorial (Estilos A..E preservando integralmente a peça) */}
          <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#FAF5EF] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                  Tratamento Profissional &amp; Fidelidade Total à Peça
                </p>
                <h3 className="font-display text-xl font-semibold text-[#11100F]">
                  Compositor Editorial Real (5 Estilos A–E)
                </h3>
                <p className="text-xs text-[#50382D]">
                  Aplica iluminação, moldura e superfícies reais de estúdio mantendo exatamente a
                  forma, o metal, as pérolas e as cores originais dos brincos.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSendToMarketingStudio({
                    imageUrl: composedPreviewUrl || selectedModel.studioImageUrl,
                    title: selectedModel.provisionalVisualTitle,
                    productId: selectedModel.suggestedProductId,
                    modelCode: selectedModel.modelCode,
                    nonce: Date.now(),
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] shrink-0"
              >
                <Wand2 className="w-4 h-4 text-[#E5BD70]" />
                <span>Abrir no Marketing Studio IA (1:1 · 4:5 · 9:16)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Seleção de Modelo + Estilo */}
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#50382D] mb-1.5">
                    Modelo Real (7 Brincos Fotógrafados)
                  </label>
                  <select
                    value={selectedModelCode}
                    onChange={(e) => setSelectedModelCode(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-medium text-[#11100F]"
                  >
                    {REAL_EARRING_MODELS.map((m) => (
                      <option key={m.modelCode} value={m.modelCode}>
                        {m.modelCode} — {m.provisionalVisualTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#50382D]">
                    Estilo de Composição Editorial (A–E)
                  </p>
                  <div className="space-y-2">
                    {CATALOG_COMPOSITION_STYLES.map((style) => {
                      const active = selectedStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setSelectedStyle(style.id)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            active
                              ? 'border-[#C49343] bg-[#FAF5EF] ring-1 ring-[#C49343]'
                              : 'border-[#EBD5C1] bg-white hover:border-[#C49343]/60'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#11100F]">
                            {style.code}. {style.label}
                          </p>
                          <p className="text-[11px] text-[#50382D] mt-0.5">{style.subtitle}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={savingComposition || composing || !composedPreviewUrl}
                    onClick={() => void handleSaveComposedStyle(false)}
                    className="py-2.5 px-3 rounded-lg border border-[#11100F] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
                  >
                    Guardar Rascunho Editado
                  </button>
                  <button
                    type="button"
                    disabled={savingComposition || composing || !composedPreviewUrl}
                    onClick={() => void handleSaveComposedStyle(true)}
                    className="py-2.5 px-3 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-50"
                  >
                    Guardar e Aprovar
                  </button>
                </div>
              </div>

              {/* Comparação Original vs Composição Editorial */}
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#50382D]">
                      Antes · Original Intocado
                    </p>
                    <div className="aspect-4/3 rounded-xl overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF]">
                      <img
                        src={
                          REAL_EARRING_PHOTOS.find((p) => p.id === selectedModel.primaryPhotoId)
                            ?.originalUrl
                        }
                        alt={`Original ${selectedModel.provisionalVisualTitle}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C49343]">
                      Depois · Estilo Selecionado
                    </p>
                    <div className="aspect-4/3 rounded-xl overflow-hidden border-2 border-[#C49343] bg-[#FAF5EF] flex items-center justify-center">
                      <canvas
                        ref={composerCanvasRef}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-semibold text-[#11100F]">
                      {selectedModel.modelCode} — {selectedModel.provisionalVisualTitle}
                    </p>
                    <p className="text-[11px] text-[#50382D]">
                      {selectedModel.commercialStatusLabel} · Nenhuma alteração geométrica aplicada.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openOwnerConfirmationModal(selectedModel)}
                    className="px-4 py-2 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] whitespace-nowrap"
                  >
                    Confirmar Preço/Stock &amp; Publicar
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 7 Modelos Tratados em WebP prontos para aprovação/confirmação */}
          <section className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#11100F]">
                7 Modelos Reais Tratados em Estúdio (WebP + Macro)
              </h3>
              <p className="text-xs text-[#50382D]">
                Cada modelo possui imagem principal em estúdio champagne, recorte macro e opção de
                confirmação comercial pela proprietária.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {REAL_EARRING_MODELS.map((model) => {
                const liveProduct = products.find((p) => p.id === model.suggestedProductId);
                return (
                  <article
                    key={model.modelCode}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="grid grid-cols-3 gap-0.5 bg-[#EBD5C1]">
                        <div className="col-span-2 aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                          <SafeImage
                            src={model.studioImageUrl}
                            alt={model.provisionalVisualTitle}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="aspect-auto bg-[#FAF5EF] overflow-hidden">
                          <SafeImage
                            src={model.macroDetailImageUrl}
                            alt={`Macro ${model.provisionalVisualTitle}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <p className="text-[11px] text-[#50382D] flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#11100F]">
                            {model.modelCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#C49343] font-semibold">
                            {model.categoryName}
                          </span>
                          {model.alternateStudioImageUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>2 ângulos reais</span>
                            </>
                          )}
                        </p>

                        <h4 className="font-display text-base font-semibold text-[#11100F]">
                          {liveProduct ? liveProduct.name : model.provisionalVisualTitle}
                        </h4>

                        <p className="text-xs text-[#50382D] leading-relaxed">
                          {model.visualSummary}
                        </p>

                        {liveProduct ? (
                          <p className="text-xs font-semibold text-[#1F6A3C] tabular-nums">
                            Confirmado pela proprietária · {formatKz(liveProduct.priceAoa)} ·{' '}
                            {liveProduct.stock} un.
                          </p>
                        ) : (
                          <p className="text-[11px] font-medium text-[#8B5A12]">
                            {model.commercialStatusLabel} (Nome, Preço Kz, Material, Stock)
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-4 pt-0 space-y-2">
                      <button
                        type="button"
                        onClick={() => openOwnerConfirmationModal(model)}
                        className="w-full py-2.5 px-3 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
                      >
                        {liveProduct
                          ? 'Atualizar Dados Confirmados'
                          : 'Confirmar Dados & Publicar Peça'}
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId === model.modelCode}
                          onClick={() => void handleRegisterTreatedModelToStage(model, 'approved')}
                          className="py-2 px-2.5 rounded-lg border border-[#1F6A3C] text-[#1F6A3C] text-[11px] font-semibold hover:bg-[#ECF8F0]"
                        >
                          Aprovar Imagem
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToMarketingStudio({
                              imageUrl: model.studioImageUrl,
                              title: liveProduct?.name || model.provisionalVisualTitle,
                              productId: liveProduct?.id || model.suggestedProductId,
                              modelCode: model.modelCode,
                              nonce: Date.now(),
                            })
                          }
                          className="py-2 px-2.5 rounded-lg border border-[#EBD5C1] text-[#11100F] text-[11px] font-semibold hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1"
                        >
                          <Sparkles className="w-3 h-3 text-[#C49343]" />
                          <span>Marketing IA</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Rascunhos Editados guardados no Firestore */}
          {stageAssets.edited.length > 0 && (
            <section className="space-y-4 pt-4 border-t border-[#EBD5C1]">
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Rascunhos Editados no Firestore ({stageAssets.edited.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {stageAssets.edited.map((asset) => (
                  <article
                    key={asset.id}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                        <SafeImage
                          src={asset.imageUrl}
                          alt={asset.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-1">
                        <p className="text-[11px] text-[#C49343] font-semibold">
                          {asset.modelCode || 'Editado'} · Rascunho privado
                        </p>
                        <h4 className="text-sm font-semibold text-[#11100F] truncate">
                          {asset.title}
                        </h4>
                        {asset.notes && <p className="text-[11px] text-[#50382D]">{asset.notes}</p>}
                      </div>
                    </div>
                    <div className="p-4 pt-0 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleAssetStageAction(asset, 'approved')}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#1F6A3C] text-white text-[11px] font-semibold hover:bg-[#17512E] inline-flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprovar</span>
                      </button>
                      {asset.originalImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setComparePhoto({
                              title: asset.title,
                              originalUrl: asset.originalImageUrl!,
                              editedUrl: asset.imageUrl,
                              subtitle: 'Original vs Composição guardada',
                            })
                          }
                          className="p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-[#FAF5EF]"
                          title="Comparar Antes vs Depois"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-[#C49343]" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onSendToMarketingStudio({
                            imageUrl: asset.imageUrl,
                            title: asset.title,
                            productId: asset.linkedProductId,
                            modelCode: asset.modelCode,
                            nonce: Date.now(),
                          })
                        }
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-[#FAF5EF]"
                        title="Enviar para Marketing Studio IA"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C49343]" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleDeleteAsset(asset)}
                        className="p-2 rounded-lg border border-[#E8BEB4] text-[#7B3B2D] hover:bg-[#FDF1EE]"
                        aria-label={`Eliminar ${asset.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ABA 3: IMAGENS APROVADAS */}
      {activeStage === 'approved' && (
        <div className="space-y-4">
          {loadingAssets ? (
            <p className="text-xs text-[#50382D]">A carregar imagens aprovadas...</p>
          ) : stageAssets.approved.length === 0 ? (
            <div className="bg-white border border-[#EBD5C1] rounded-2xl p-10 text-center space-y-2">
              <p className="font-display text-lg font-semibold text-[#11100F]">
                Nenhuma imagem pendente na fila de aprovadas
              </p>
              <p className="text-xs text-[#50382D]">
                Na aba &ldquo;Imagens editadas&rdquo;, aprove uma fotografia tratada para a
                associar como imagem principal ou secundária de um produto.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {stageAssets.approved.map((asset) => {
                const chosenProductId =
                  targetProductByAsset[asset.id] || asset.linkedProductId || products[0]?.id || '';
                return (
                  <article
                    key={asset.id}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                        <SafeImage
                          src={asset.imageUrl}
                          alt={asset.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-2">
                        <p className="text-[11px] text-[#1F6A3C] font-semibold">
                          Aprovada {asset.modelCode ? `· ${asset.modelCode}` : ''} ·{' '}
                          {formatFirestoreTimestamp(asset.updatedAt)}
                        </p>
                        <h4 className="text-sm font-semibold text-[#11100F]">{asset.title}</h4>
                        {asset.notes && <p className="text-[11px] text-[#50382D]">{asset.notes}</p>}
                      </div>
                    </div>

                    <div className="p-4 pt-0 space-y-2.5">
                      <select
                        value={chosenProductId}
                        onChange={(e) =>
                          setTargetProductByAsset((prev) => ({
                            ...prev,
                            [asset.id]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                      >
                        {products.length === 0 ? (
                          <option value="">Sem produtos publicados ainda</option>
                        ) : (
                          products.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name}
                            </option>
                          ))
                        )}
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId === asset.id || products.length === 0}
                          onClick={() => void handleAssociateAsset(asset, true)}
                          className="py-2 px-2.5 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D] disabled:opacity-50 inline-flex items-center justify-center gap-1"
                        >
                          <Star className="w-3 h-3 text-[#E5BD70]" />
                          <span>Principal &amp; Publicar</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === asset.id || products.length === 0}
                          onClick={() => void handleAssociateAsset(asset, false)}
                          className="py-2 px-2.5 rounded-lg bg-[#C49343] text-white text-[11px] font-semibold hover:bg-[#50382D] disabled:opacity-50 inline-flex items-center justify-center gap-1"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Secundária</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === asset.id}
                          onClick={() => void handleAssetStageAction(asset, 'edited')}
                          className="flex-1 py-1.5 px-2.5 rounded-lg border border-[#EBD5C1] text-[11px] font-medium text-[#50382D] hover:bg-[#FAF5EF]"
                        >
                          Voltar a Edição
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToMarketingStudio({
                              imageUrl: asset.imageUrl,
                              title: asset.title,
                              productId: chosenProductId,
                              modelCode: asset.modelCode,
                              nonce: Date.now(),
                            })
                          }
                          className="p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-[#FAF5EF]"
                          title="Enviar para Marketing Studio IA"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#C49343]" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === asset.id}
                          onClick={() => void handleDeleteAsset(asset)}
                          className="p-2 rounded-lg border border-[#E8BEB4] text-[#7B3B2D] hover:bg-[#FDF1EE]"
                          aria-label={`Eliminar ${asset.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ABA 4: IMAGENS PUBLICADAS */}
      {activeStage === 'published' && (
        <div className="space-y-4">
          {loadingAssets ? (
            <p className="text-xs text-[#50382D]">A carregar imagens publicadas...</p>
          ) : stageAssets.published.length === 0 ? (
            <div className="bg-white border border-[#EBD5C1] rounded-2xl p-10 text-center space-y-2">
              <p className="font-display text-lg font-semibold text-[#11100F]">
                Nenhuma imagem publicada pelo pipeline visual
              </p>
              <p className="text-xs text-[#50382D]">
                Quando confirmar um dos 7 modelos reais ou associar uma imagem aprovada a um
                produto, aparecerá aqui com opção de retirar da loja ou definir como principal.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {stageAssets.published.map((asset) => {
                const linkedProduct = products.find((p) => p.id === asset.linkedProductId);
                return (
                  <article
                    key={asset.id}
                    className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                        <SafeImage
                          src={asset.imageUrl}
                          alt={asset.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#1F6A3C] flex flex-wrap items-center gap-1.5">
                          <span>Publicada na Loja</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {asset.isPrimaryProductPhoto ? 'Foto Principal' : 'Foto Secundária'}
                          </span>
                        </p>
                        <h4 className="text-sm font-semibold text-[#11100F]">{asset.title}</h4>
                        {linkedProduct && (
                          <p className="text-xs text-[#50382D]">
                            Produto: <strong className="text-[#11100F]">{linkedProduct.name}</strong>{' '}
                            ({formatKz(linkedProduct.priceAoa)})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-4 pt-0 flex flex-wrap gap-2">
                      {!asset.isPrimaryProductPhoto && linkedProduct && (
                        <button
                          type="button"
                          disabled={busyId === asset.id}
                          onClick={() => void handleAssociateAsset(asset, true)}
                          className="py-2 px-3 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D]"
                        >
                          Definir Principal
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleAssetStageAction(asset, 'approved')}
                        className="flex-1 py-2 px-3 rounded-lg border border-[#EBD5C1] text-[11px] font-semibold text-[#50382D] hover:bg-[#FAF5EF] inline-flex items-center justify-center gap-1"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Retirar da Loja</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSendToMarketingStudio({
                            imageUrl: asset.imageUrl,
                            title: linkedProduct?.name || asset.title,
                            productId: asset.linkedProductId,
                            modelCode: asset.modelCode,
                            nonce: Date.now(),
                          })
                        }
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-[#FAF5EF]"
                        title="Criar Material no Marketing Studio IA"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C49343]" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === asset.id}
                        onClick={() => void handleDeleteAsset(asset)}
                        className="p-2 rounded-lg border border-[#E8BEB4] text-[#7B3B2D] hover:bg-[#FDF1EE]"
                        aria-label={`Eliminar ${asset.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: COMPARAÇÃO ANTES VS DEPOIS (ORIGINAL VS EDITADA) */}
      {comparePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/70 backdrop-blur-xs"
          onClick={() => setComparePhoto(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#EBD5C1] pb-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#11100F]">
                  Comparação Visual · {comparePhoto.title}
                </h3>
                <p className="text-xs text-[#50382D] mt-0.5">{comparePhoto.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setComparePhoto(null)}
                className="p-1.5 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:text-[#11100F]"
                aria-label="Fechar comparação"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
                  Fotografia Original (Intocada)
                </p>
                <div className="aspect-3/4 rounded-xl overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF]">
                  <img
                    src={comparePhoto.originalUrl}
                    alt={`Original — ${comparePhoto.title}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#C49343]">
                  Imagem Tratada Estúdio Champagne (WebP)
                </p>
                <div className="aspect-4/3 rounded-xl overflow-hidden border-2 border-[#C49343] bg-[#FAF5EF]">
                  <SafeImage
                    src={comparePhoto.editedUrl}
                    alt={`Editada — ${comparePhoto.title}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAÇÃO COMERCIAL PELA PROPRIETÁRIA (SEM DADOS INVENTADOS) */}
      {confirmingModel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/70 backdrop-blur-xs overflow-y-auto"
          onClick={() => setConfirmingModel(null)}
        >
          <form
            onSubmit={(e) => void handleConfirmAndPublishModel(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5 shadow-2xl my-8"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#EBD5C1] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                  Confirmação Comercial · {confirmingModel.modelCode}
                </p>
                <h3 className="font-display text-xl font-semibold text-[#11100F]">
                  Confirmar Dados Reais da Peça
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingModel(null)}
                className="p-1.5 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:text-[#11100F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1]">
              <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#EBD5C1] shrink-0">
                <SafeImage
                  src={confirmingModel.studioImageUrl}
                  alt={confirmingModel.provisionalVisualTitle}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="text-xs space-y-0.5 min-w-0">
                <p className="font-semibold text-[#11100F]">
                  Referência visual: {confirmingModel.provisionalVisualTitle}
                </p>
                <p className="text-[#50382D]">{confirmingModel.visualSummary}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Nome oficial da peça (confirmado pela proprietária)
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={officialName}
                  onChange={(e) => setOfficialName(e.target.value)}
                  placeholder={`Ex.: ${confirmingModel.provisionalVisualTitle}`}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Preço oficial em Kz
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={officialPriceAoa}
                  onChange={(e) => setOfficialPriceAoa(e.target.value)}
                  placeholder="Aguarda confirmação em Kz"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Stock real disponível
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={officialStock}
                  onChange={(e) => setOfficialStock(e.target.value)}
                  placeholder="Quantidade exata"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Material confirmado
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={officialMaterial}
                  onChange={(e) => setOfficialMaterial(e.target.value)}
                  placeholder="Pendente para confirmação da proprietária"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#50382D] mb-1">Categoria</label>
                <select
                  value={officialCategoryId}
                  onChange={(e) => setOfficialCategoryId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Coleção especial (opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={officialSpecialCollection}
                  onChange={(e) => setOfficialSpecialCollection(e.target.value)}
                  placeholder="Ex.: Seleção Caála · Cerimónia & Brilho"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#50382D] mb-1">
                  Descrição comercial
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={officialDescription}
                  onChange={(e) => setOfficialDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-[#11100F]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialActive}
                  onChange={(e) => setOfficialActive(e.target.checked)}
                />
                <span>Ativo na loja</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialFeatured}
                  onChange={(e) => setOfficialFeatured(e.target.checked)}
                />
                <span>Destaque</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialIsNew}
                  onChange={(e) => setOfficialIsNew(e.target.checked)}
                />
                <span>Novidade</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialIsOwnerSuggestion}
                  onChange={(e) => setOfficialIsOwnerSuggestion(e.target.checked)}
                />
                <span>Sugestão proprietária</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#EBD5C1]">
              <button
                type="button"
                onClick={() => setConfirmingModel(null)}
                className="px-4 py-2.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#50382D] hover:text-[#11100F]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingConfirmedProduct}
                className="px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60"
              >
                {savingConfirmedProduct ? 'A publicar...' : 'Confirmar e Publicar Peça'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
