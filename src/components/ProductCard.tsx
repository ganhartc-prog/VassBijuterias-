import React, { useEffect, useState } from 'react';
import { Check, Eye, Heart, MessageCircle, ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LUXURY_EASE } from '../animations/motionPresets';
import { useCart } from '../contexts/CartContext';
import { useFavorites } from '../contexts/FavoritesContext';
import type { Product } from '../types';
import {
  PRICE_PENDING_LABEL,
  buildWhatsAppProductInquiryUrl,
  formatKz,
  isPricePending,
  isRealPromotion,
} from '../utils/formatters';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  onSelectProduct: (product: Product) => void;
}

export function ProductCard({ product, onSelectProduct }: ProductCardProps) {
  const { addItem } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [justAdded, setJustAdded] = useState(false);

  const favorited = isFavorite(product.id);
  const pricePending = isPricePending(product);
  const hasPromoPrice =
    !pricePending &&
    typeof product.compareAtPriceAoa === 'number' &&
    product.compareAtPriceAoa > product.priceAoa;
  const isPromo = isRealPromotion(product);
  const outOfStock = !pricePending && product.stock <= 0;

  const secondaryImage = product.galleryUrls?.find(
    (url) => url && url !== product.imageUrl,
  );

  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 1200);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  const handleQuickAdd = () => {
    if (outOfStock || pricePending) return;
    addItem(product, 1);
    setJustAdded(true);
  };

  const whatsappInquiryUrl = buildWhatsAppProductInquiryUrl({
    name: product.name,
    sku: product.sku,
    priceLabel: pricePending ? PRICE_PENDING_LABEL : formatKz(product.priceAoa),
    quantity: 1,
  });

  return (
    <article className="group bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:shadow-sm hover:border-[#C49343]/60">
      <div>
        <div className="relative aspect-4/3 overflow-hidden bg-[#FAF5EF]">
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="block w-full h-full text-left relative"
            aria-label={`Ver detalhes de ${product.name}`}
          >
            <SafeImage
              src={product.imageUrl}
              alt={product.name}
              fallbackTitle={product.name}
              className={`w-full h-full object-cover transition-all duration-500 ease-out group-hover:scale-[1.03] ${
                secondaryImage ? 'group-hover:opacity-0' : ''
              }`}
            />
            {secondaryImage && (
              <SafeImage
                src={secondaryImage}
                alt={`${product.name} — vista alternativa`}
                fallbackTitle={product.name}
                className="absolute inset-0 w-full h-full object-cover opacity-0 scale-[1.01] transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-[1.04]"
              />
            )}
          </button>

          <motion.button
            whileTap={{ scale: 0.86 }}
            type="button"
            onClick={() => toggleFavorite(product)}
            aria-label={
              favorited
                ? `Remover ${product.name} dos favoritos`
                : `Adicionar ${product.name} aos favoritos`
            }
            aria-pressed={favorited}
            className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
              favorited
                ? 'bg-[#11100F] border-[#11100F] text-[#E5BD70]'
                : 'bg-white/90 border-[#EBD5C1] text-[#50382D] hover:text-[#11100F] hover:bg-white'
            }`}
          >
            <motion.span
              key={favorited ? 'fav-on' : 'fav-off'}
              initial={{ scale: 0.75 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.22, ease: LUXURY_EASE }}
              className="inline-flex"
            >
              <Heart className={`w-4 h-4 ${favorited ? 'fill-current' : ''}`} />
            </motion.span>
          </motion.button>
        </div>

        <div className="p-5 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#50382D]">
            <span className="uppercase tracking-[0.14em] font-semibold text-[#C49343]">
              {product.categoryName}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`tabular-nums ${
                outOfStock ? 'text-[#991B1B] font-medium' : 'text-[#50382D]'
              }`}
            >
              {pricePending
                ? 'Disponibilidade sob consulta'
                : outOfStock
                  ? 'Esgotado'
                  : product.stock <= 3
                    ? `Últimas ${product.stock} un.`
                    : `${product.stock} em stock`}
            </span>
            {isPromo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#991B1B]">Promoção</span>
              </>
            )}
            {!isPromo && product.isNew && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#11100F]">Novidade</span>
              </>
            )}
            {product.isOwnerSuggestion && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#50382D]">Sugestão da proprietária</span>
              </>
            )}
          </div>

          <h3 className="font-display text-lg font-semibold text-[#11100F] leading-snug">
            <button
              type="button"
              onClick={() => onSelectProduct(product)}
              className="text-left hover:text-[#C49343] transition-colors"
            >
              {product.name}
            </button>
          </h3>

          <p className="text-xs text-[#50382D] line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        </div>
      </div>

      <div className="px-5 pb-5 pt-3 border-t border-[#EBD5C1]/60 flex items-center justify-between gap-3">
        <div className="min-w-0">
          {pricePending ? (
            <p className="text-xs font-semibold text-[#50382D] leading-snug">
              {PRICE_PENDING_LABEL}
            </p>
          ) : (
            <>
              <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
                {formatKz(product.priceAoa)}
              </p>
              {hasPromoPrice && product.compareAtPriceAoa && (
                <p className="text-xs text-[#50382D]/70 line-through tabular-nums">
                  {formatKz(product.compareAtPriceAoa)}
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EBD5C1] text-xs font-medium text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] transition-colors whitespace-nowrap"
            aria-label={`Ver detalhes de ${product.name}`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Detalhes</span>
          </button>
          {pricePending ? (
            <a
              href={whatsappInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-semibold hover:bg-[#50382D] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#E5BD70]" />
              <span>Consultar</span>
            </a>
          ) : (
            <motion.button
              whileTap={outOfStock ? undefined : { scale: 0.96 }}
              type="button"
              disabled={outOfStock}
              onClick={handleQuickAdd}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                justAdded
                  ? 'bg-[#11100F]'
                  : 'bg-[#8B5A12] hover:bg-[#11100F]'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {justAdded ? (
                  <motion.span
                    key="added"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: LUXURY_EASE }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 text-[#E5BD70]" />
                    <span>Adicionado</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="add"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: LUXURY_EASE }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{outOfStock ? 'Esgotado' : 'Adicionar'}</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          )}
        </div>
      </div>
    </article>
  );
}
