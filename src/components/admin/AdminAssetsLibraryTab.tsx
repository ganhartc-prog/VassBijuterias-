import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Images,
  Link2,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  VASS_STUDIO_PHOTO_ASSETS,
  type VassStudioPhotoAsset,
} from '../../config/vassStudioAssets';
import { useToast } from '../../contexts/ToastContext';
import {
  associateApprovedImageToProductAdmin,
  deleteBrandAssetAdmin,
  fetchBrandAssetsAdmin,
  fetchCampaignsAdmin,
  updateBrandAssetStatusAdmin,
  upsertBrandAssetAdmin,
} from '../../services/boutiqueService';
import type {
  AssetApprovalStatus,
  BrandAsset,
  BrandAssetKind,
  MarketingCampaign,
  Product,
  StorageProvider,
} from '../../types';
import { formatFirestoreTimestamp } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';
import { AssetLibraryPickerModal } from './AssetLibraryPickerModal';
import { WhatsAppNewPhotosNotice } from './WhatsAppNewPhotosNotice';

interface AdminAssetsLibraryTabProps {
  products: Product[];
  storageProvider: StorageProvider;
  onReloadCatalog: () => Promise<void>;
}

const KIND_LABELS: Record<BrandAssetKind, string> = {
  logo: 'Logótipo / Marca',
  banner_hero: 'Banner Hero',
  banner_promo: 'Banner Promocional',
  campaign: 'Campanha IA',
  product_photo: 'Foto de Produto',
  gallery: 'Galeria Editorial',
};

export function AdminAssetsLibraryTab({
  products,
  onReloadCatalog,
}: AdminAssetsLibraryTabProps) {
  const { pushToast } = useToast();

  const [assets, setAssets] = useState<BrandAsset[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | AssetApprovalStatus>('all');

  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<BrandAssetKind>('product_photo');
  const [newImageUrl, setNewImageUrl] = useState<string>(VASS_STUDIO_PHOTO_ASSETS[0].url);
  const [newNotes, setNewNotes] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [targetProductByAsset, setTargetProductByAsset] = useState<Record<string, string>>({});
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const [liveAssets, liveCampaigns] = await Promise.all([
        fetchBrandAssetsAdmin(),
        fetchCampaignsAdmin(),
      ]);
      setAssets(liveAssets);
      setCampaigns(liveCampaigns);
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao carregar biblioteca de assets',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const filteredAssets = useMemo(() => {
    if (statusFilter === 'all') return assets;
    return assets.filter((a) => a.status === statusFilter);
  }, [assets, statusFilter]);

  const handleAssociateStudioAssetToProduct = async (
    studioAsset: VassStudioPhotoAsset,
    productId: string,
  ) => {
    if (!productId) {
      pushToast({ type: 'error', title: 'Selecione um produto do catálogo.' });
      return;
    }
    setBusyAssetId(studioAsset.id);
    try {
      await associateApprovedImageToProductAdmin({
        productId,
        imageUrl: studioAsset.url,
        title: `${studioAsset.code} · ${studioAsset.title}`,
        setAsPrimary: studioAsset.role === 'primary',
      });
      await onReloadCatalog();
      pushToast({
        type: 'success',
        title: `${studioAsset.code} aplicado ao produto`,
        description:
          studioAsset.role === 'primary'
            ? 'Definido como fotografia principal (servida gratuitamente pelo Cloudflare).'
            : 'Adicionado como segundo ângulo na galeria do produto.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao associar foto ao produto',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleCopyAssetUrl = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      pushToast({ type: 'info', title: 'Caminho copiado', description: `${label}: ${url}` });
    } catch {
      pushToast({ type: 'info', title: 'Caminho do asset', description: url });
    }
  };

  const handleCreateDraftAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await upsertBrandAssetAdmin({
        title: newTitle,
        kind: newKind,
        imageUrl: newImageUrl,
        status: 'draft',
        publishedToStore: false,
        notes: newNotes,
      });
      setNewTitle('');
      setNewNotes('');
      await loadLibrary();
      pushToast({
        type: 'success',
        title: 'Asset guardado como rascunho privado',
        description: 'Não aparecerá na loja pública enquanto não for aprovado e publicado.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha ao guardar asset',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (
    asset: BrandAsset,
    nextStatus: AssetApprovalStatus,
    publishedToStore: boolean,
  ) => {
    setBusyAssetId(asset.id);
    try {
      await updateBrandAssetStatusAdmin({
        assetId: asset.id,
        status: nextStatus,
        publishedToStore,
        linkedProductId: asset.linkedProductId,
      });
      await loadLibrary();
      pushToast({
        type: 'success',
        title:
          nextStatus === 'approved'
            ? publishedToStore
              ? 'Asset aprovado e publicado na loja'
              : 'Asset aprovado'
            : 'Asset marcado como rejeitado',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha ao atualizar asset',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleAssociateToProduct = async (asset: BrandAsset) => {
    const productId =
      targetProductByAsset[asset.id] || asset.linkedProductId || products[0]?.id;
    if (!productId) {
      pushToast({ type: 'error', title: 'Selecione um produto do catálogo.' });
      return;
    }
    setBusyAssetId(asset.id);
    try {
      await associateApprovedImageToProductAdmin({
        productId,
        imageUrl: asset.imageUrl,
        title: asset.title,
        setAsPrimary: true,
      });
      await updateBrandAssetStatusAdmin({
        assetId: asset.id,
        status: 'approved',
        publishedToStore: true,
        linkedProductId: productId,
      });
      await Promise.all([onReloadCatalog(), loadLibrary()]);
      pushToast({
        type: 'success',
        title: 'Imagem aprovada e associada ao produto',
        description: 'A alteração já se reflete no catálogo da loja pública.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao associar imagem ao produto',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDeleteAsset = async (asset: BrandAsset) => {
    setBusyAssetId(asset.id);
    try {
      await deleteBrandAssetAdmin(asset.id);
      await loadLibrary();
      pushToast({ type: 'info', title: `Asset "${asset.title}" eliminado` });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao eliminar asset',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyAssetId(null);
    }
  };

  return (
    <div className="space-y-8">
      <WhatsAppNewPhotosNotice />

      {/* 8 Fotografias Profissionais de Estúdio VASS-001..007 incluídas na app */}
      <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#FAF5EF] pb-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#11100F] inline-flex items-center gap-2">
              <Images className="w-5 h-5 text-[#C49343]" />
              <span>Biblioteca de Estúdio Incluída ({VASS_STUDIO_PHOTO_ASSETS.length} fotos)</span>
            </h2>
            <p className="text-xs text-[#50382D] mt-0.5">
              VASS-001 a VASS-007 (discos duplos com 2 ângulos) — incluídas diretamente no Cloudflare
              (0 Kz, sem Firebase Storage).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {VASS_STUDIO_PHOTO_ASSETS.map((studioAsset) => {
            const busy = busyAssetId === studioAsset.id;
            const matchedProduct = products.find(
              (p) => (p.sku ?? '').toUpperCase() === studioAsset.code,
            );
            const selectedPid =
              targetProductByAsset[studioAsset.id] || matchedProduct?.id || products[0]?.id || '';

            return (
              <div
                key={studioAsset.id}
                className="border border-[#EBD5C1] rounded-xl overflow-hidden bg-[#FAF5EF]/40 flex flex-col justify-between"
              >
                <div className="relative aspect-[3/4] bg-[#FAF5EF] overflow-hidden">
                  <SafeImage
                    src={studioAsset.url}
                    alt={studioAsset.alt}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#11100F]/85 text-[#E5BD70] text-[10px] font-mono font-semibold">
                    {studioAsset.code}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-white/95 text-[#50382D] text-[10px] font-semibold border border-[#EBD5C1]">
                    {studioAsset.role === 'secondary_angle' ? '2º ângulo' : 'Principal'}
                  </span>
                </div>

                <div className="p-3 space-y-2.5">
                  <div className="space-y-0.5">
                    <p className="text-[10px] font-semibold text-[#9A6B22]">
                      {studioAsset.categoryName}
                    </p>
                    <p className="text-xs font-semibold text-[#11100F] leading-snug">
                      {studioAsset.title}
                    </p>
                    <p className="text-[10px] font-mono text-[#50382D] truncate">
                      {studioAsset.filename}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyAssetUrl(studioAsset.url, studioAsset.code)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EBD5C1] bg-white text-[11px] font-medium text-[#50382D] hover:text-[#11100F] flex-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copiar URL</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTitle(`${studioAsset.code} · ${studioAsset.title}`);
                        setNewImageUrl(studioAsset.url);
                        setNewKind('product_photo');
                        setNewNotes(studioAsset.notes);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#C49343]/60 bg-white text-[11px] font-medium text-[#11100F] hover:bg-[#FAF5EF]"
                    >
                      Usar
                    </button>
                  </div>

                  {products.length > 0 && (
                    <div className="pt-2 border-t border-[#EBD5C1]/60 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedPid}
                          onChange={(e) =>
                            setTargetProductByAsset((prev) => ({
                              ...prev,
                              [studioAsset.id]: e.target.value,
                            }))
                          }
                          aria-label={`Escolher produto para ${studioAsset.code}`}
                          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-white border border-[#EBD5C1] text-[10px]"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku ? `${p.sku} · ` : ''}
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !selectedPid}
                          onClick={() =>
                            void handleAssociateStudioAssetToProduct(studioAsset, selectedPid)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#11100F] text-white text-[10px] font-semibold hover:bg-[#50382D] disabled:opacity-50 shrink-0"
                        >
                          <Link2 className="w-3 h-3 text-[#E5BD70]" />
                          <span>Aplicar</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreateDraftAsset}
          className="lg:col-span-4 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-4"
        >
          <div className="border-b border-[#FAF5EF] pb-3">
            <h2 className="font-display text-lg font-semibold text-[#11100F] inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#C49343]" />
              <span>Registar Asset no Firestore</span>
            </h2>
            <p className="text-xs text-[#50382D] mt-0.5">
              Associe um asset já incluído na app como rascunho privado de curadoria.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Título do asset</label>
            <input
              type="text"
              required
              maxLength={120}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ex.: Brincos Pérola Editorial"
              className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Categoria visual</label>
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as BrandAssetKind)}
              className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            >
              {Object.entries(KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#EBD5C1] bg-[#FAF5EF] shrink-0">
                <SafeImage src={newImageUrl} alt="Pré-visualização" className="w-full h-full object-cover" />
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C49343] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF]"
              >
                <Images className="w-3.5 h-3.5 text-[#C49343]" />
                <span>Escolher da Biblioteca</span>
              </button>
            </div>
            <WhatsAppNewPhotosNotice compact />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Notas internas</label>
            <input
              type="text"
              maxLength={240}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Opcional: campanha ou produto de destino"
              className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 px-4 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-50"
          >
            {creating ? 'A gravar rascunho...' : 'Guardar como Rascunho'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#FAF5EF] pb-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#11100F]">
                Biblioteca de Assets ({filteredAssets.length})
              </h3>
              <p className="text-xs text-[#50382D]">
                Apenas assets com estado <strong>Aprovado</strong> e publicados ficam acessíveis à
                loja pública.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'draft', label: 'Rascunhos' },
                  { id: 'approved', label: 'Aprovados' },
                  { id: 'rejected', label: 'Rejeitados' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-[#11100F] text-white'
                      : 'bg-[#FAF5EF] text-[#50382D] hover:text-[#11100F]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="text-xs text-[#50382D] py-8 text-center">
              A carregar biblioteca de assets...
            </p>
          ) : filteredAssets.length === 0 ? (
            <p className="text-sm text-[#50382D] py-8 text-center">
              Sem assets registados neste filtro. Carregue uma fotografia ou aprove uma criação no
              Marketing Studio IA.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAssets.map((asset) => {
                const busy = busyAssetId === asset.id;
                const selectedPid =
                  targetProductByAsset[asset.id] || asset.linkedProductId || products[0]?.id || '';
                return (
                  <div
                    key={asset.id}
                    className="border border-[#EBD5C1] rounded-xl overflow-hidden bg-[#FAF5EF]/40 flex flex-col justify-between"
                  >
                    <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                      <SafeImage
                        src={asset.imageUrl}
                        alt={asset.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#C49343]">
                            {KIND_LABELS[asset.kind]}
                          </span>
                          <span
                            className={`font-semibold ${
                              asset.status === 'approved'
                                ? 'text-[#16A34A]'
                                : asset.status === 'rejected'
                                  ? 'text-[#991B1B]'
                                  : 'text-[#8B5A12]'
                            }`}
                          >
                            {asset.status === 'approved'
                              ? asset.publishedToStore
                                ? 'Aprovado · Publicado'
                                : 'Aprovado (Privado)'
                              : asset.status === 'rejected'
                                ? 'Rejeitado'
                                : 'Rascunho Privado'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#11100F] truncate">
                          {asset.title}
                        </p>
                        <p className="text-[11px] text-[#50382D]">
                          {formatFirestoreTimestamp(asset.updatedAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {asset.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusChange(asset, 'approved', false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-semibold hover:bg-[#15803D] disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprovar</span>
                          </button>
                        )}
                        {asset.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleStatusChange(asset, 'approved', !asset.publishedToStore)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C49343] bg-white text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
                          >
                            {asset.publishedToStore ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Retirar da Loja</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-[#C49343]" />
                                <span>Publicar na Loja</span>
                              </>
                            )}
                          </button>
                        )}
                        {asset.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusChange(asset, 'rejected', false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8BEB4] text-[11px] font-semibold text-[#7B3B2D] hover:bg-[#FDF1EE] disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Rejeitar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteAsset(asset)}
                          className="p-1.5 rounded-lg text-[#50382D] hover:text-[#991B1B]"
                          aria-label={`Eliminar ${asset.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {products.length > 0 && (
                        <div className="pt-2 border-t border-[#EBD5C1]/60 space-y-1.5">
                          <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#50382D]">
                            Associar a Produto do Catálogo
                          </label>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={selectedPid}
                              onChange={(e) =>
                                setTargetProductByAsset((prev) => ({
                                  ...prev,
                                  [asset.id]: e.target.value,
                                }))
                              }
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#EBD5C1] text-[11px]"
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busy || !selectedPid}
                              onClick={() => void handleAssociateToProduct(asset)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#11100F] text-white text-[11px] font-semibold hover:bg-[#50382D] disabled:opacity-50 whitespace-nowrap"
                            >
                              <Link2 className="w-3 h-3 text-[#E5BD70]" />
                              <span>Aplicar</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {campaigns.length > 0 && (
        <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#11100F]">
              Materiais Guardados do Marketing Studio ({campaigns.length})
            </h3>
            <p className="text-xs text-[#50382D]">
              Campanhas editoriais guardadas exclusivamente no painel administrativo.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="border border-[#EBD5C1] rounded-xl overflow-hidden bg-[#FAF5EF]/40"
              >
                <div className="aspect-square bg-[#FAF5EF] overflow-hidden">
                  <SafeImage
                    src={camp.imageUrl}
                    alt={camp.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-semibold text-[#C49343] truncate">{camp.productName}</span>
                    <span
                      className={`font-semibold ${
                        camp.status === 'approved' ? 'text-[#16A34A]' : 'text-[#8B5A12]'
                      }`}
                    >
                      {camp.status === 'approved' ? 'Aprovada' : 'Rascunho'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#11100F] line-clamp-2">
                    {camp.headline}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <AssetLibraryPickerModal
        open={pickerOpen}
        title="Escolher Fotografia da Biblioteca de Estúdio"
        selectedUrl={newImageUrl}
        onSelect={(url, opt) => {
          setNewImageUrl(url);
          if (!newTitle.trim()) {
            setNewTitle(opt.code ? `${opt.code} · ${opt.label}` : opt.label);
          }
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
