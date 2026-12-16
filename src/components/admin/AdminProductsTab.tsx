import React, { useMemo, useState } from 'react';
import {
  Copy,
  Database,
  PackagePlus,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { VISUAL_ASSETS } from '../../config/brand';
import { useToast } from '../../contexts/ToastContext';
import {
  removeProduct,
  seedInitialCatalogAdmin,
  upsertProduct,
} from '../../services/boutiqueService';
import { uploadBoutiqueImage } from '../../services/storageService';
import type { Category, Product, StorageProvider } from '../../types';
import { formatKz, isSafeMediaUrl } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminProductsTabProps {
  categories: Category[];
  products: Product[];
  isUsingLiveFirestore: boolean;
  storageProvider: StorageProvider;
  lowStockThreshold: number;
  onReloadCatalog: () => Promise<void>;
  onJumpToStock: (productId: string) => void;
}

const PRESET_STUDIO_IMAGES = [
  { label: 'Real MOD-01 · Brincos Discos Duplos Dourados', url: VISUAL_ASSETS.realEarring01Front },
  { label: 'Real MOD-01 · Discos Duplos (Ângulo Secundário)', url: VISUAL_ASSETS.realEarring01Alt },
  { label: 'Real MOD-02 · Brincos Esfera & Gaiola Dourada', url: VISUAL_ASSETS.realEarring02Studio },
  { label: 'Real MOD-03 · Brincos Aro Trançado Esmeralda', url: VISUAL_ASSETS.realEarring03Studio },
  { label: 'Real MOD-04 · Brincos Gota Dourada Espelhada', url: VISUAL_ASSETS.realEarring04Studio },
  { label: 'Real MOD-05 · Argolas Ovais Tubulares Douradas', url: VISUAL_ASSETS.realEarring05Studio },
  { label: 'Real MOD-06 · Meias Argolas Duplas Caneladas', url: VISUAL_ASSETS.realEarring06Studio },
  { label: 'Real MOD-07 · Brincos Orgânicos Creme & Esfera', url: VISUAL_ASSETS.realEarring07Studio },
  { label: 'Editorial · Brincos em Pedestal Travertino', url: VISUAL_ASSETS.earringsPedestal },
  { label: 'Editorial · Colares sobre Seda Champagne', url: VISUAL_ASSETS.catColares },
  { label: 'Editorial · Pulseira Cinco Esferas & Argolas', url: VISUAL_ASSETS.braceletsRings },
  { label: 'Editorial · Anéis Esculturais Champagne', url: VISUAL_ASSETS.catAneis },
  { label: 'Editorial · Argolas Tubulares Douradas', url: VISUAL_ASSETS.catArgolas },
  { label: 'Editorial · Conjunto Coordenado de Luxo', url: VISUAL_ASSETS.catConjuntos },
  { label: 'Editorial · Outros Acessórios Femininos', url: VISUAL_ASSETS.catOutros },
  { label: 'Editorial · Embalagem & Caixa Champagne', url: VISUAL_ASSETS.packagingChampagne },
];

export function AdminProductsTab({
  categories,
  products,
  isUsingLiveFirestore,
  storageProvider,
  lowStockThreshold,
  onReloadCatalog,
  onJumpToStock,
}: AdminProductsTabProps) {
  const { pushToast } = useToast();

  const [editingId, setEditingId] = useState('');
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 'brincos');
  const [regularPriceAoa, setRegularPriceAoa] = useState('7500');
  const [promoPriceAoa, setPromoPriceAoa] = useState('');
  const [stock, setStock] = useState('10');
  const [material, setMaterial] = useState('Banho dourado artesanal');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string>(VISUAL_ASSETS.earringsPedestal);
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [extraPhotoUrl, setExtraPhotoUrl] = useState('');
  const [featured, setFeatured] = useState(true);
  const [isNew, setIsNew] = useState(true);
  const [isOwnerSuggestion, setIsOwnerSuggestion] = useState(false);
  const [specialCollection, setSpecialCollection] = useState('');
  const [ownerConfirmed, setOwnerConfirmed] = useState(true);
  const [active, setActive] = useState(true);

  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive' | 'low' | 'out'>('all');
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetForm = () => {
    setEditingId('');
    setSku('');
    setName('');
    setCategoryId(categories[0]?.id ?? 'brincos');
    setRegularPriceAoa('7500');
    setPromoPriceAoa('');
    setStock('10');
    setMaterial('Banho dourado artesanal');
    setDescription('');
    setImageUrl(VISUAL_ASSETS.earringsPedestal);
    setGalleryUrls([]);
    setExtraPhotoUrl('');
    setFeatured(true);
    setIsNew(true);
    setIsOwnerSuggestion(false);
    setSpecialCollection('');
    setOwnerConfirmed(true);
    setActive(true);
  };

  const loadProductIntoForm = (product: Product, asDuplicate = false) => {
    setEditingId(asDuplicate ? '' : product.id);
    setSku(
      asDuplicate
        ? `${product.sku || 'VA'}-COPIA`
        : product.sku || product.id.toUpperCase().slice(0, 16),
    );
    setName(asDuplicate ? `${product.name} (Cópia)` : product.name);
    setCategoryId(product.categoryId);

    const hasPromo =
      typeof product.compareAtPriceAoa === 'number' &&
      product.compareAtPriceAoa > product.priceAoa;
    setRegularPriceAoa(String(hasPromo ? product.compareAtPriceAoa : product.priceAoa));
    setPromoPriceAoa(hasPromo ? String(product.priceAoa) : '');

    setStock(String(product.stock));
    setMaterial(product.material);
    setDescription(product.description);
    setImageUrl(product.imageUrl);
    setGalleryUrls(
      (product.galleryUrls ?? []).filter((u) => u !== product.imageUrl),
    );
    setFeatured(product.featured);
    setIsNew(Boolean(product.isNew));
    setIsOwnerSuggestion(Boolean(product.isOwnerSuggestion));
    setSpecialCollection(product.specialCollection ?? '');
    setOwnerConfirmed(product.ownerConfirmed ?? true);
    setActive(product.active);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'primary' | 'gallery',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      pushToast({
        type: 'error',
        title: 'Imagem demasiado grande',
        description: 'Escolha um ficheiro JPEG, PNG ou WebP até 3.5 MB.',
      });
      return;
    }
    setUploadingImage(true);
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
        prefix: 'produto',
      });
      if (target === 'primary') {
        setImageUrl(uploadedUrl);
      } else {
        setGalleryUrls((prev) => Array.from(new Set([...prev, uploadedUrl])).slice(0, 4));
      }
      pushToast({ type: 'success', title: 'Fotografia carregada' });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha no carregamento',
        description: error instanceof Error ? error.message : 'Erro ao carregar imagem.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddGalleryUrl = () => {
    const clean = extraPhotoUrl.trim();
    if (!clean || !isSafeMediaUrl(clean)) {
      pushToast({ type: 'error', title: 'URL de fotografia inválido' });
      return;
    }
    setGalleryUrls((prev) => Array.from(new Set([...prev, clean])).slice(0, 4));
    setExtraPhotoUrl('');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      pushToast({
        type: 'error',
        title: 'Campos obrigatórios em falta',
        description: 'Preencha o nome e a descrição da peça.',
      });
      return;
    }

    const basePrice = Math.max(0, Math.round(Number(regularPriceAoa) || 0));
    const parsedPromo = Math.round(Number(promoPriceAoa) || 0);
    const hasValidPromo = promoPriceAoa.trim() !== '' && parsedPromo > 0 && parsedPromo < basePrice;

    if (promoPriceAoa.trim() !== '' && parsedPromo >= basePrice) {
      pushToast({
        type: 'error',
        title: 'Preço promocional inválido',
        description: 'O preço promocional deve ser inferior ao preço base.',
      });
      return;
    }

    setSavingProduct(true);
    try {
      const cat = categories.find((c) => c.id === categoryId);
      const finalGallery = Array.from(new Set([imageUrl, ...galleryUrls])).slice(0, 5);
      await upsertProduct({
        id: editingId,
        sku: sku.trim() || undefined,
        name,
        categoryId,
        categoryName: cat?.name ?? 'Acessórios',
        description,
        priceAoa: hasValidPromo ? parsedPromo : basePrice,
        compareAtPriceAoa: hasValidPromo ? basePrice : undefined,
        stock: Number(stock) || 0,
        imageUrl,
        galleryUrls: finalGallery,
        featured,
        isNew,
        isPromotion: hasValidPromo,
        isOwnerSuggestion,
        specialCollection: specialCollection.trim() || undefined,
        ownerConfirmed,
        active,
        material,
      });
      await onReloadCatalog();
      resetForm();
      pushToast({
        type: 'success',
        title: editingId ? 'Peça atualizada no catálogo' : 'Nova peça publicada',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao guardar peça',
        description: error instanceof Error ? error.message : 'Erro ao guardar produto.',
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteProduct) return;
    setDeleting(true);
    try {
      await removeProduct(confirmDeleteProduct.id);
      await onReloadCatalog();
      if (editingId === confirmDeleteProduct.id) resetForm();
      pushToast({ type: 'success', title: `${confirmDeleteProduct.name} eliminado` });
      setConfirmDeleteProduct(null);
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao eliminar',
        description: error instanceof Error ? error.message : 'Erro ao remover produto.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalogAdmin();
      await onReloadCatalog();
      pushToast({
        type: 'success',
        title: 'Catálogo base gravado no Firestore',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao inicializar',
        description: error instanceof Error ? error.message : 'Falha ao inicializar catálogo.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (filterCategory !== 'all' && p.categoryId !== filterCategory) return false;
      if (filterStatus === 'active' && !p.active) return false;
      if (filterStatus === 'inactive' && p.active) return false;
      if (filterStatus === 'out' && p.stock > 0) return false;
      if (filterStatus === 'low' && (p.stock <= 0 || p.stock > lowStockThreshold)) return false;

      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          (p.sku ?? '').toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [products, searchQuery, filterCategory, filterStatus, lowStockThreshold]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Gestão de Produtos
          </h2>
          <p className="text-xs text-[#50382D]">
            Crie, edite, duplique ou organize as peças publicadas na loja em Kz.
          </p>
        </div>
        {!isUsingLiveFirestore && (
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCatalog()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60 self-start"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'A gravar...' : 'Inicializar Catálogo Base'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Formulário Completo de Produto */}
        <form
          onSubmit={handleSaveProduct}
          className="lg:col-span-5 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#EBD5C1]/60 pb-3">
            <h3 className="font-display text-xl font-semibold text-[#11100F] inline-flex items-center gap-2">
              <PackagePlus className="w-5 h-5 text-[#C49343]" />
              <span>{editingId ? 'Editar Peça' : 'Nova Peça'}</span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#50382D] hover:text-[#11100F]"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Nome da peça
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Brincos Dourados Kwanza"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Ref. / SKU
              </label>
              <input
                type="text"
                maxLength={40}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="VA-BRI-01"
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">Categoria</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Quantidade em stock
              </label>
              <input
                type="number"
                min={0}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Preço base (Kz)
              </label>
              <input
                type="number"
                min={0}
                required
                value={regularPriceAoa}
                onChange={(e) => setRegularPriceAoa(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Preço promocional (Kz)
              </label>
              <input
                type="number"
                min={0}
                value={promoPriceAoa}
                onChange={(e) => setPromoPriceAoa(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Material / Acabamento
            </label>
            <input
              type="text"
              maxLength={80}
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Descrição</label>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes da peça, brilho, conforto e ocasiões recomendadas."
              className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          {/* Fotografia principal + Galeria */}
          <div className="space-y-2.5 border-t border-[#EBD5C1]/60 pt-3">
            <label className="block text-xs font-medium text-[#50382D]">
              Fotografia principal
            </label>
            <div className="flex items-center gap-3">
              <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#FAF5EF] border border-[#EBD5C1] shrink-0">
                <SafeImage src={imageUrl} alt="Pré-visualização" className="w-full h-full object-cover" />
              </div>
              <select
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
              >
                {PRESET_STUDIO_IMAGES.map((preset) => (
                  <option key={preset.url} value={preset.url}>
                    {preset.label}
                  </option>
                ))}
                {!PRESET_STUDIO_IMAGES.some((p) => p.url === imageUrl) && (
                  <option value={imageUrl}>
                    Fotografia carregada ({imageUrl.slice(0, 26)}...)
                  </option>
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C49343] text-xs font-medium text-[#11100F] hover:bg-[#FAF5EF] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#C49343]" />
                <span>{uploadingImage ? 'A carregar...' : 'Carregar foto principal'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleImageFileUpload(e, 'primary')}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EBD5C1] text-xs font-medium text-[#50382D] hover:text-[#11100F] cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>Foto adicional</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleImageFileUpload(e, 'gallery')}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={extraPhotoUrl}
                onChange={(e) => setExtraPhotoUrl(e.target.value)}
                placeholder="Ou colar URL de foto adicional..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
              />
              <button
                type="button"
                onClick={handleAddGalleryUrl}
                className="px-3 py-1.5 rounded-lg border border-[#EBD5C1] text-xs font-medium hover:bg-[#FAF5EF]"
              >
                Juntar
              </button>
            </div>

            {galleryUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {galleryUrls.map((u) => (
                  <div
                    key={u}
                    className="relative w-14 h-12 rounded-lg overflow-hidden border border-[#EBD5C1]"
                  >
                    <SafeImage src={u} alt="Galeria" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryUrls((prev) => prev.filter((item) => item !== u))
                      }
                      aria-label="Remover foto adicional"
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#11100F] text-white flex items-center justify-center"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Coleção especial (opcional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={specialCollection}
              onChange={(e) => setSpecialCollection(e.target.value)}
              placeholder="Ex.: Seleção Caála · Cerimónia & Brilho"
              className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1 text-xs text-[#50382D]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              <span>Produto ativo na loja</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
              />
              <span>Destaque na homepage</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isNew}
                onChange={(e) => setIsNew(e.target.checked)}
              />
              <span>Etiqueta Novidade</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isOwnerSuggestion}
                onChange={(e) => setIsOwnerSuggestion(e.target.checked)}
              />
              <span>Sugestão da proprietária</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer col-span-2">
              <input
                type="checkbox"
                checked={ownerConfirmed}
                onChange={(e) => setOwnerConfirmed(e.target.checked)}
              />
              <span>Nome, preço e stock confirmados pela proprietária</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProduct}
            className="w-full py-3 px-4 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4 text-[#E5BD70]" />
            <span>
              {savingProduct
                ? 'A gravar...'
                : editingId
                  ? 'Guardar Alterações'
                  : 'Publicar Peça na Boutique'}
            </span>
          </button>
        </form>

        {/* Pesquisa, Filtros e Lista */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#EBD5C1] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#50382D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar nome ou SKU..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
              />
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(
                  e.target.value as 'all' | 'active' | 'inactive' | 'low' | 'out',
                )
              }
              className="px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            >
              <option value="all">Todos os estados</option>
              <option value="active">Ativos na loja</option>
              <option value="inactive">Inativos / Ocultos</option>
              <option value="low">Stock reduzido (≤{lowStockThreshold})</option>
              <option value="out">Esgotados (0)</option>
            </select>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#EBD5C1] rounded-2xl p-10 text-center space-y-4">
              <div className="w-32 aspect-4/3 rounded-xl overflow-hidden mx-auto border border-[#EBD5C1]">
                <SafeImage
                  src={VISUAL_ASSETS.adminEmptyBox}
                  alt="Sem peças correspondentes"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1">
                <p className="font-display text-lg font-semibold text-[#11100F]">
                  Nenhuma peça nesta vista
                </p>
                <p className="text-xs text-[#50382D]">
                  Publique uma nova peça ao lado ou ajuste os filtros de pesquisa.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProducts.map((product) => {
                const low = product.stock > 0 && product.stock <= lowStockThreshold;
                const out = product.stock <= 0;
                return (
                  <div
                    key={product.id}
                    className="bg-white border border-[#EBD5C1] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-[#FAF5EF] border border-[#EBD5C1]">
                        <SafeImage
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] text-[#50382D] flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[#11100F]">
                            {product.sku || product.id.slice(0, 10).toUpperCase()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#C49343] font-medium">
                            {product.categoryName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`tabular-nums font-medium ${
                              out
                                ? 'text-[#991B1B]'
                                : low
                                  ? 'text-[#D97706]'
                                  : 'text-[#50382D]'
                            }`}
                          >
                            {product.stock} un.
                          </span>
                          {!product.active && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#991B1B]">Oculto</span>
                            </>
                          )}
                        </p>

                        <h4 className="text-sm font-semibold text-[#11100F] truncate">
                          {product.name}
                        </h4>

                        <p className="text-sm font-semibold text-[#11100F] tabular-nums">
                          {formatKz(product.priceAoa)}
                          {product.compareAtPriceAoa &&
                            product.compareAtPriceAoa > product.priceAoa && (
                              <span className="ml-2 text-xs text-[#50382D]/60 line-through">
                                {formatKz(product.compareAtPriceAoa)}
                              </span>
                            )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToStock(product.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#EBD5C1] text-xs font-medium text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF]"
                      >
                        Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProductIntoForm(product, true)}
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF]"
                        title="Duplicar peça"
                        aria-label={`Duplicar ${product.name}`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProductIntoForm(product, false)}
                        className="px-3 py-1.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:border-[#C49343]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProduct(product)}
                        className="p-2 rounded-lg text-[#50382D] hover:text-[#991B1B] hover:bg-[#FAF5EF]"
                        aria-label={`Eliminar ${product.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Confirmação Antes de Eliminar */}
      {confirmDeleteProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/60 backdrop-blur-xs"
          onClick={() => setConfirmDeleteProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-xl font-semibold text-[#11100F]">
              Confirmar Eliminação
            </h3>
            <p className="text-sm text-[#50382D] leading-relaxed">
              Tem a certeza de que pretende eliminar permanentemente{' '}
              <strong className="text-[#11100F]">{confirmDeleteProduct.name}</strong> do
              catálogo? Se pretender apenas ocultar temporariamente da loja, desmarque a opção
              &ldquo;Produto ativo na loja&rdquo;.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteProduct(null)}
                className="px-4 py-2 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#50382D] hover:text-[#11100F]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] disabled:opacity-60"
              >
                {deleting ? 'A eliminar...' : 'Eliminar Definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
