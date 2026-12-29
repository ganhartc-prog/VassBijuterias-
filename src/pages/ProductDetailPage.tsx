import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LUXURY_EASE,
  fadeInUp,
  staggerGrid,
  staggerItem,
} from '../animations/motionPresets';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { BRAND_INFO } from '../config/brand';
import { useCart } from '../contexts/CartContext';
import { useFavorites } from '../contexts/FavoritesContext';
import type { Product, StoreSettings } from '../types';
import {
  PRICE_PENDING_LABEL,
  buildWhatsAppContactUrl,
  formatKz,
  isPricePending,
  isRealPromotion,
} from '../utils/formatters';

interface ProductDetailPageProps {
  product: Product | null;
  allProducts: Product[];
  storeSettings?: StoreSettings | null;
  onBackToCatalog: (categoryId?: string) => void;
  onSelectProduct: (product: Product) => void;
}

export function ProductDetailPage({
  product,
  allProducts,
  storeSettings,
  onBackToCatalog,
  onSelectProduct,
}: ProductDetailPageProps) {
  const { addItem, openDrawer } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
    setZoomed(false);
    setJustAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 1200);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const urls = [product.imageUrl, ...(product.galleryUrls ?? [])].filter(Boolean);
    return Array.from(new Set(urls));
  }, [product]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const activeOthers = allProducts.filter((p) => p.active && p.id !== product.id);
    const sameCategory = activeOthers.filter((p) => p.categoryId === product.categoryId);
    const otherCategories = activeOthers.filter((p) => p.categoryId !== product.categoryId);
    return [...sameCategory, ...otherCategories].slice(0, 3);
  }, [allProducts, product]);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#11100F]">
          Peça não encontrada no catálogo
        </h1>
        <p className="text-sm text-[#50382D]">
          Esta peça pode ter sido removida ou atualizada pela boutique.
        </p>
        <button
          type="button"
          onClick={() => onBackToCatalog()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar aos Produtos</span>
        </button>
      </div>
    );
  }

  const pricePending = isPricePending(product);
  const maxOrderQty = pricePending ? 20 : Math.min(20, Math.max(0, product.stock));
  const outOfStock = !pricePending && product.stock <= 0;
  const favorited = isFavorite(product.id);
  const hasPromoPrice =
    !pricePending &&
    typeof product.compareAtPriceAoa === 'number' &&
    product.compareAtPriceAoa > product.priceAoa;
  const isPromo = isRealPromotion(product);
  const activeImage = gallery[selectedImageIdx] ?? product.imageUrl;

  const refLine = product.sku ? `\n• Referência: ${product.sku}` : '';
  const whatsappMessage = pricePending
    ? `Olá VASS-ACESSÓRIOS! Gostaria de confirmar o preço e disponibilidade da peça:\n• Peça: ${product.name}${refLine}\n• Estado: ${PRICE_PENDING_LABEL}\n• Quantidade pretendida: ${quantity}`
    : `Olá VASS-ACESSÓRIOS! Gostaria de encomendar:\n• Peça: ${product.name}${refLine}\n• Quantidade: ${quantity}\n• Preço unitário: ${formatKz(product.priceAoa)}\n• Total estimado: ${formatKz(product.priceAoa * quantity)}`;

  const handleImageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
      {/* Navegação de regresso */}
      <nav aria-label="Caminho do produto" className="flex flex-wrap items-center gap-2 text-xs text-[#50382D]">
        <button
          type="button"
          onClick={() => onBackToCatalog()}
          className="inline-flex items-center gap-1.5 font-medium text-[#11100F] hover:text-[#C49343] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Produtos</span>
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => onBackToCatalog(product.categoryId)}
          className="hover:text-[#C49343] transition-colors"
        >
          {product.categoryName}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#11100F] font-medium truncate">{product.name}</span>
      </nav>

      {/* Ficha Principal do Produto */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Galeria com Crossfade & Zoom Interativo */}
        <div className="lg:col-span-6 space-y-4">
          <div
            onMouseMove={handleImageMouseMove}
            onMouseLeave={() => setZoomed(false)}
            onClick={() => setZoomed((z) => !z)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' && gallery.length > 1) {
                e.preventDefault();
                setSelectedImageIdx((idx) => (idx + 1) % gallery.length);
                setZoomed(false);
              } else if (e.key === 'ArrowLeft' && gallery.length > 1) {
                e.preventDefault();
                setSelectedImageIdx((idx) => (idx - 1 + gallery.length) % gallery.length);
                setZoomed(false);
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setZoomed((z) => !z);
              }
            }}
            aria-label={zoomed ? 'Desativar zoom na fotografia' : 'Ativar zoom na fotografia'}
            className={`relative aspect-4/3 rounded-2xl overflow-hidden border border-[#EBD5C1] bg-white select-none ${
              zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
          >
            <div
              className="w-full h-full transition-transform duration-300 ease-out"
              style={{
                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                transform: zoomed ? 'scale(1.85)' : 'scale(1)',
              }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeImage}
                  initial={{ opacity: 0.25, scale: 1.01 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.25 }}
                  transition={{ duration: 0.24, ease: LUXURY_EASE }}
                  className="w-full h-full"
                >
                  <SafeImage
                    src={activeImage}
                    alt={product.name}
                    fallbackTitle={product.name}
                    priority
                    className="w-full h-full object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
              aria-label={zoomed ? 'Reduzir zoom' : 'Ampliar fotografia'}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-[#EBD5C1] text-xs font-medium text-[#11100F] hover:bg-white shadow-xs transition-colors"
            >
              {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              <span>{zoomed ? 'Reduzir' : 'Ampliar'}</span>
            </button>
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {gallery.map((url, idx) => {
                const viewLabel =
                  idx === 0 ? 'Principal' : idx === gallery.length - 1 && url.includes('macro') ? 'Detalhe' : `Vista ${idx + 1}`;
                return (
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    key={url}
                    type="button"
                    onClick={() => {
                      setSelectedImageIdx(idx);
                      setZoomed(false);
                    }}
                    aria-label={`Ver ${viewLabel} de ${product.name}`}
                    className={`group rounded-xl overflow-hidden border transition-all bg-white text-left ${
                      selectedImageIdx === idx
                        ? 'border-[#C49343] ring-2 ring-[#C49343]/30'
                        : 'border-[#EBD5C1] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="aspect-4/3 overflow-hidden">
                      <SafeImage
                        src={url}
                        alt={`${product.name} — ${viewLabel}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="block px-1.5 py-1 text-[10px] font-medium text-center text-[#50382D] truncate">
                      {viewLabel}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        {/* Informações & Compra */}
        <motion.div
          variants={fadeInUp}
          initial="hidden"
          animate="visible"
          className="lg:col-span-6 bg-white border border-[#EBD5C1] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#50382D]">
              <button
                type="button"
                onClick={() => onBackToCatalog(product.categoryId)}
                className="uppercase tracking-[0.18em] font-semibold text-[#C49343] hover:underline"
              >
                {product.categoryName}
              </button>
              <span aria-hidden="true">·</span>
              <span
                className={`tabular-nums font-medium ${
                  outOfStock ? 'text-[#991B1B]' : 'text-[#50382D]'
                }`}
              >
                {pricePending
                  ? 'Disponibilidade sob consulta'
                  : outOfStock
                    ? 'Indisponível de momento'
                    : `Disponível (${product.stock} em stock)`}
              </span>
              {product.sku && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#11100F]">{product.sku}</span>
                </>
              )}
              {isPromo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#991B1B]">Em Promoção</span>
                </>
              )}
              {product.isOwnerSuggestion && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#50382D]">Sugestão da proprietária</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#11100F] leading-tight">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline gap-3">
              {pricePending ? (
                <p className="font-display text-2xl font-semibold text-[#50382D]">
                  {PRICE_PENDING_LABEL}
                </p>
              ) : (
                <>
                  <p className="font-display text-3xl font-semibold text-[#11100F] tabular-nums">
                    {formatKz(product.priceAoa)}
                  </p>
                  {hasPromoPrice && product.compareAtPriceAoa && (
                    <>
                      <p className="text-base text-[#50382D]/70 line-through tabular-nums">
                        {formatKz(product.compareAtPriceAoa)}
                      </p>
                      <p className="text-xs font-semibold text-[#991B1B] tabular-nums">
                        Poupança de {formatKz(product.compareAtPriceAoa - product.priceAoa)}
                      </p>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {product.description && (
            <p className="text-sm sm:text-base text-[#50382D] leading-relaxed">
              {product.description}
            </p>
          )}

          <dl className="border-t border-b border-[#EBD5C1] py-4 space-y-2.5 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#50382D]">Material &amp; Acabamento</dt>
              <dd className="text-[#11100F] font-medium text-right">
                {product.material?.trim() || 'A confirmar pela boutique'}
              </dd>
            </div>
            {product.specialCollection && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[#50382D]">Coleção especial</dt>
                <dd className="text-[#C49343] font-medium text-right">
                  {product.specialCollection}
                </dd>
              </div>
            )}
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#50382D]">Pagamento em Angola</dt>
              <dd className="text-[#11100F] font-medium text-right">
                Multicaixa Express · Dinheiro Físico
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-[#50382D]">Boutique</dt>
              <dd className="text-[#11100F] font-medium text-right">{BRAND_INFO.location}</dd>
            </div>
          </dl>

          {/* Seletor de Quantidade & Ações */}
          <div className="space-y-4">
            {!outOfStock && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-[#11100F]">Quantidade</span>
                <div className="flex items-center border border-[#EBD5C1] rounded-lg bg-[#FAF5EF]">
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Diminuir quantidade"
                    className="p-2.5 text-[#50382D] hover:text-[#11100F] disabled:opacity-40 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </motion.button>
                  <motion.span
                    key={quantity}
                    initial={{ scale: 0.78, opacity: 0.5 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.16, ease: LUXURY_EASE }}
                    className="px-4 text-sm font-semibold tabular-nums text-[#11100F] inline-block min-w-[42px] text-center"
                  >
                    {quantity}
                  </motion.span>
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxOrderQty, q + 1))}
                    disabled={quantity >= maxOrderQty}
                    aria-label="Aumentar quantidade"
                    className="p-2.5 text-[#50382D] hover:text-[#11100F] disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>
            )}

            <div className={pricePending ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
              {!pricePending && (
                <motion.button
                  whileTap={outOfStock ? undefined : { scale: 0.98 }}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    addItem(product, quantity);
                    setJustAdded(true);
                    openDrawer();
                  }}
                  className="w-full py-3.5 px-5 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4 text-[#E5BD70]" />
                      <span>Adicionado ao Carrinho</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4 text-[#E5BD70]" />
                      <span>{outOfStock ? 'Peça Esgotada' : 'Adicionar ao Carrinho'}</span>
                    </>
                  )}
                </motion.button>
              )}

              <motion.a
                whileTap={{ scale: 0.98 }}
                href={buildWhatsAppContactUrl(whatsappMessage, storeSettings?.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className={`w-full py-3.5 px-5 rounded-lg text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
                  pricePending
                    ? 'bg-[#11100F] text-[#FAF5EF] hover:bg-[#50382D]'
                    : 'bg-[#8B5A12] text-white hover:bg-[#11100F]'
                }`}
              >
                <MessageCircle className={`w-4 h-4 ${pricePending ? 'text-[#E5BD70]' : ''}`} />
                <span>{pricePending ? 'Consultar Preço e Stock no WhatsApp' : 'Comprar pelo WhatsApp'}</span>
              </motion.a>
            </div>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => toggleFavorite(product)}
              className={`w-full py-2.5 px-4 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
                favorited
                  ? 'border-[#C49343] bg-[#FAF5EF] text-[#11100F]'
                  : 'border-[#EBD5C1] text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF]'
              }`}
            >
              <motion.span
                key={favorited ? 'pdp-fav-on' : 'pdp-fav-off'}
                initial={{ scale: 0.78 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.2, ease: LUXURY_EASE }}
                className="inline-flex"
              >
                <Heart className={`w-4 h-4 text-[#C49343] ${favorited ? 'fill-current' : ''}`} />
              </motion.span>
              <span>{favorited ? 'Guardado nos Favoritos' : 'Adicionar aos Favoritos'}</span>
            </motion.button>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#50382D] pt-1">
            <ShieldCheck className="w-4 h-4 text-[#C49343] shrink-0 mt-0.5" />
            <p>
              Embalagem especial VASS-ACESSÓRIOS incluída e atendimento personalizado via WhatsApp
              ({storeSettings?.whatsapp || BRAND_INFO.whatsappDisplay}).
            </p>
          </div>
        </motion.div>
      </div>

      {/* Produtos Relacionados */}
      {relatedProducts.length > 0 && (
        <section className="space-y-6 border-t border-[#EBD5C1] pt-12">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                Combine com Elegância
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] mt-1">
                Produtos Relacionados
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onBackToCatalog(product.categoryId)}
              className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
            >
              Ver mais em {product.categoryName}
            </button>
          </div>

          <motion.div
            variants={staggerGrid}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {relatedProducts.map((rel) => (
              <motion.div variants={staggerItem} key={rel.id}>
                <ProductCard product={rel} onSelectProduct={onSelectProduct} />
              </motion.div>
            ))}
          </motion.div>
        </section>
      )}
    </div>
  );
}

export default ProductDetailPage;
