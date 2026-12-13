import React, { useState } from 'react';
import { FolderKanban, Save, Trash2, Upload } from 'lucide-react';
import { VISUAL_ASSETS } from '../../config/brand';
import { useToast } from '../../contexts/ToastContext';
import { removeCategory, upsertCategory } from '../../services/boutiqueService';
import { uploadBoutiqueImage } from '../../services/storageService';
import type { Category, StorageProvider } from '../../types';
import { SafeImage } from '../SafeImage';

interface AdminCategoriesTabProps {
  categories: Category[];
  storageProvider: StorageProvider;
  onReloadCatalog: () => Promise<void>;
}

const CATEGORY_PRESET_IMAGES = [
  { label: 'Brincos em Pedestal', url: VISUAL_ASSETS.earringsPedestal },
  { label: 'Colares em Seda', url: VISUAL_ASSETS.catColares },
  { label: 'Pulseiras & Cinco Esferas', url: VISUAL_ASSETS.braceletsRings },
  { label: 'Anéis Champagne', url: VISUAL_ASSETS.catAneis },
  { label: 'Argolas Douradas', url: VISUAL_ASSETS.catArgolas },
  { label: 'Conjuntos de Luxo', url: VISUAL_ASSETS.catConjuntos },
  { label: 'Outros Acessórios', url: VISUAL_ASSETS.catOutros },
  { label: 'Promoções & Embalagem', url: VISUAL_ASSETS.bannerPromocoes },
];

export function AdminCategoriesTab({
  categories,
  storageProvider,
  onReloadCatalog,
}: AdminCategoriesTabProps) {
  const { pushToast } = useToast();

  const [editingCatId, setEditingCatId] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(String(categories.length + 1));
  const [catImageUrl, setCatImageUrl] = useState<string>(VISUAL_ASSETS.earringsPedestal);
  const [catActive, setCatActive] = useState(true);
  const [uploadingCatImg, setUploadingCatImg] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);

  const resetCategoryForm = () => {
    setEditingCatId('');
    setCatName('');
    setCatDesc('');
    setCatOrder(String(categories.length + 1));
    setCatImageUrl(VISUAL_ASSETS.earringsPedestal);
    setCatActive(true);
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatOrder(String(cat.displayOrder));
    setCatImageUrl(cat.imageUrl);
    setCatActive(cat.active);
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      pushToast({
        type: 'error',
        title: 'Imagem demasiado grande',
        description: 'Utilize uma imagem até 3.5 MB.',
      });
      return;
    }
    setUploadingCatImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
        reader.readAsDataURL(file);
      });
      const uploadedUrl = await uploadBoutiqueImage({
        dataUrl,
        provider: storageProvider,
        prefix: 'categoria',
      });
      setCatImageUrl(uploadedUrl);
      pushToast({ type: 'success', title: 'Imagem da categoria carregada' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao carregar imagem.';
      pushToast({ type: 'error', title: 'Falha no upload', description: msg });
    } finally {
      setUploadingCatImg(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCategory(true);
    try {
      await upsertCategory({
        id: editingCatId || catName,
        name: catName,
        slug: editingCatId || catName,
        description: catDesc || 'Seleção exclusiva VASS-ACESSÓRIOS.',
        imageUrl: catImageUrl,
        displayOrder: Number(catOrder) || 1,
        active: catActive,
      });
      await onReloadCatalog();
      resetCategoryForm();
      pushToast({
        type: 'success',
        title: editingCatId ? 'Categoria atualizada' : 'Nova categoria adicionada',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao guardar categoria.';
      pushToast({ type: 'error', title: 'Falha ao guardar categoria', description: msg });
    } finally {
      setSavingCategory(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    setDeletingCategory(true);
    try {
      await removeCategory(categoryToDelete.id);
      await onReloadCatalog();
      pushToast({
        type: 'success',
        title: `Categoria "${categoryToDelete.name}" eliminada`,
      });
      setCategoryToDelete(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao eliminar categoria.';
      pushToast({ type: 'error', title: 'Erro ao eliminar', description: msg });
    } finally {
      setDeletingCategory(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveCategory}
          className="lg:col-span-5 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#FAF5EF] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#11100F] inline-flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-[#C49343]" />
              <span>{editingCatId ? 'Editar Categoria' : 'Nova Categoria'}</span>
            </h2>
            {editingCatId && (
              <button
                type="button"
                onClick={resetCategoryForm}
                className="text-xs font-medium text-[#50382D] hover:text-[#11100F]"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Nome da categoria
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ex.: Tornozeleiras"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">Ordem</label>
              <input
                type="number"
                min={0}
                max={100}
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Descrição</label>
            <textarea
              rows={3}
              maxLength={280}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Descrição curta exibida nos filtros da loja."
              className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#50382D]">
              Fotografia da categoria
            </label>
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF] shrink-0">
                <SafeImage
                  src={catImageUrl}
                  alt={catName || 'Categoria'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 space-y-2">
                <select
                  value={catImageUrl}
                  onChange={(e) => setCatImageUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
                >
                  {CATEGORY_PRESET_IMAGES.map((preset) => (
                    <option key={preset.url} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                  {!CATEGORY_PRESET_IMAGES.some((p) => p.url === catImageUrl) && (
                    <option value={catImageUrl}>Fotografia carregada</option>
                  )}
                </select>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C49343] text-xs font-medium text-[#11100F] hover:bg-[#FAF5EF] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#C49343]" />
                  <span>{uploadingCatImg ? 'A carregar...' : 'Carregar foto própria'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleCategoryImageUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#50382D] cursor-pointer">
            <input
              type="checkbox"
              checked={catActive}
              onChange={(e) => setCatActive(e.target.checked)}
            />
            <span>Visível na boutique pública</span>
          </label>

          <button
            type="submit"
            disabled={savingCategory}
            className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4 text-[#E5BD70]" />
            <span>
              {savingCategory
                ? 'A guardar...'
                : editingCatId
                  ? 'Atualizar Categoria'
                  : 'Guardar Categoria'}
            </span>
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#FAF5EF] pb-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Categorias da Loja ({categories.length})
              </h3>
              <p className="text-xs text-[#50382D]">
                Sincronizadas em tempo real com a barra de exploração e filtros da loja pública.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-3.5 rounded-xl border border-[#EBD5C1] bg-[#FAF5EF]/45 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#FAF5EF] shrink-0">
                    <SafeImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#50382D] tabular-nums">
                      Ordem #{cat.displayOrder} ·{' '}
                      <span className={cat.active ? 'text-[#16A34A] font-medium' : 'text-[#991B1B]'}>
                        {cat.active ? 'Ativa' : 'Oculta'}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-[#11100F] truncate">{cat.name}</p>
                    <p className="text-xs text-[#50382D] truncate">{cat.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditCategory(cat)}
                    className="px-3 py-1.5 rounded-lg border border-[#EBD5C1] bg-white text-xs font-medium text-[#11100F] hover:bg-[#FAF5EF]"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryToDelete(cat)}
                    className="p-2 rounded-lg text-[#50382D] hover:text-[#991B1B] hover:bg-white"
                    aria-label={`Eliminar categoria ${cat.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {categoryToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#EBD5C1] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#11100F]">
              Eliminar categoria?
            </h3>
            <p className="text-sm text-[#50382D]">
              Tem a certeza de que pretende remover <strong>{categoryToDelete.name}</strong>? As
              peças associadas não serão apagadas, mas deixarão de aparecer nesta categoria.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingCategory}
                onClick={() => setCategoryToDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingCategory}
                onClick={() => void confirmDeleteCategory()}
                className="px-4 py-2 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] disabled:opacity-60"
              >
                {deletingCategory ? 'A eliminar...' : 'Confirmar Eliminação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
