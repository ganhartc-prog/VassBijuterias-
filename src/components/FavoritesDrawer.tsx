import React, { useEffect } from 'react';
import { Heart, MessageCircle, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LUXURY_EASE, drawerBackdrop, drawerSlide } from '../animations/motionPresets';
import { useCart } from '../contexts/CartContext';
import { useFavorites } from '../contexts/FavoritesContext';
import type { Product } from '../types';
import {
  PRICE_PENDING_LABEL,
  buildWhatsAppProductInquiryUrl,
  formatProductPriceLabel,
  isPricePending,
} from '../utils/formatters';
import { SafeImage } from './SafeImage';

interface FavoritesDrawerProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
}

export function FavoritesDrawer({
  products,
  onSelectProduct,
}: FavoritesDrawerProps) {
  const { favoriteIds, isDrawerOpen, closeDrawer, toggleFavorite } = useFavorites();
  const { addItem, openDrawer: openCart } = useCart();

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen, closeDrawer]);

  const favoriteProducts = products.filter(
    (p) => p.active && favoriteIds.includes(p.id),
  );

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <motion.div
          key="favorites-backdrop"
          variants={drawerBackdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-50 flex justify-end bg-[#11100F]/55 backdrop-blur-xs"
          onClick={closeDrawer}
        >
          <motion.aside
            variants={drawerSlide}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-[#FAF5EF] border-l border-[#EBD5C1] flex flex-col shadow-2xl"
            aria-label="Peças favoritas"
          >
            <div className="px-6 py-5 border-b border-[#EBD5C1] bg-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#11100F]">
                  Favoritos
                </h2>
                <p className="text-xs text-[#50382D] mt-0.5">
                  As suas peças guardadas na boutique
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={closeDrawer}
                className="p-2 rounded-lg text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] transition-colors"
                aria-label="Fechar favoritos"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {favoriteProducts.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-white border border-[#EBD5C1] flex items-center justify-center mx-auto text-[#C49343]">
                    <Heart className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#11100F]">
                      Ainda sem peças favoritas
                    </h3>
                    <p className="text-sm text-[#50382D] mt-1">
                      Toque no coração em qualquer peça do catálogo para a guardar aqui.
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {favoriteProducts.map((product) => (
                      <motion.li
                        layout
                        key={product.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 18 }}
                        transition={{ duration: 0.22, ease: LUXURY_EASE }}
                        className="flex gap-3.5 bg-white border border-[#EBD5C1] rounded-xl p-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            closeDrawer();
                            onSelectProduct(product);
                          }}
                          className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-[#FAF5EF]"
                        >
                          <SafeImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                        </button>

                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                closeDrawer();
                                onSelectProduct(product);
                              }}
                              className="text-left min-w-0"
                            >
                              <p className="text-sm font-semibold text-[#11100F] truncate hover:text-[#C49343] transition-colors">
                                {product.name}
                              </p>
                              <p className="text-xs text-[#7A5114] font-semibold tabular-nums mt-0.5">
                                {formatProductPriceLabel(product)}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavorite(product)}
                              className="p-1 text-[#50382D] hover:text-[#991B1B] transition-colors"
                              aria-label={`Remover ${product.name} dos favoritos`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-2">
                            <span className="text-xs text-[#50382D] tabular-nums">
                              {isPricePending(product)
                                ? 'Sob consulta'
                                : product.stock > 0
                                  ? `${product.stock} em stock`
                                  : 'Indisponível'}
                            </span>
                            {isPricePending(product) ? (
                              <a
                                href={buildWhatsAppProductInquiryUrl({
                                  name: product.name,
                                  sku: product.sku,
                                  priceLabel: PRICE_PENDING_LABEL,
                                  quantity: 1,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-medium hover:bg-[#50382D] transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-[#E5BD70]" />
                                <span>Consultar</span>
                              </a>
                            ) : (
                              <motion.button
                                whileTap={{ scale: 0.96 }}
                                type="button"
                                disabled={product.stock <= 0}
                                onClick={() => {
                                  addItem(product, 1);
                                  closeDrawer();
                                  openCart();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#11100F] text-white text-xs font-medium hover:bg-[#50382D] transition-colors disabled:opacity-40"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>{product.stock > 0 ? 'Adicionar' : 'Esgotado'}</span>
                              </motion.button>
                            )}
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
