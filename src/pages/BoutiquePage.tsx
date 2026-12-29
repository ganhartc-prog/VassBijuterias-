import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  MessageCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LUXURY_EASE,
  fadeInUp,
  staggerGrid,
  staggerItem,
  tabPanelTransition,
} from '../animations/motionPresets';
import { HeroCinematicSlider } from '../components/HeroCinematicSlider';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { BRAND_INFO, VISUAL_ASSETS } from '../config/brand';
import { REAL_EARRING_MODELS } from '../config/realProductCatalog';
import type {
  AppRoute,
  CatalogCollectionTab,
  CatalogSortOption,
  Category,
  Product,
  StoreSettings,
} from '../types';
import {
  PRICE_PENDING_LABEL,
  buildWhatsAppContactUrl,
  buildWhatsAppProductInquiryUrl,
  isPricePending,
  isRealPromotion,
} from '../utils/formatters';

interface BoutiquePageProps {
  mode: 'home' | 'catalog';
  categories: Category[];
  products: Product[];
  storeSettings?: StoreSettings | null;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategoryId: string;
  onSelectCategoryId: (categoryId: string) => void;
  collectionTab: CatalogCollectionTab;
  onChangeCollectionTab: (tab: CatalogCollectionTab) => void;
  onSelectProduct: (product: Product) => void;
  onOpenCatalogWithCategory: (categoryId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

type PriceRangeFilter = 'all' | 'ate_5000' | '5000_10000' | 'acima_10000';

function toTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

function isProductOnPromotion(product: Product): boolean {
  return isRealPromotion(product);
}

export function BoutiquePage({
  mode,
  categories,
  products,
  storeSettings,
  loading,
  error,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategoryId,
  collectionTab,
  onChangeCollectionTab,
  onSelectProduct,
  onOpenCatalogWithCategory,
  onNavigate,
}: BoutiquePageProps) {
  const [priceRange, setPriceRange] = useState<PriceRangeFilter>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyPromotions, setOnlyPromotions] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('recentes');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const hasSalesHistory = useMemo(
    () => activeProducts.some((p) => (p.salesCount ?? 0) > 0),
    [activeProducts],
  );

  const featuredProducts = useMemo(
    () => activeProducts.filter((p) => p.featured).slice(0, 6),
    [activeProducts],
  );

  const newProducts = useMemo(
    () => activeProducts.filter((p) => p.isNew).slice(0, 4),
    [activeProducts],
  );

  const promoProducts = useMemo(
    () => activeProducts.filter((p) => isProductOnPromotion(p)).slice(0, 4),
    [activeProducts],
  );

  const ownerSuggestionProducts = useMemo(
    () => activeProducts.filter((p) => p.isOwnerSuggestion).slice(0, 4),
    [activeProducts],
  );

  const specialCollectionProducts = useMemo(
    () =>
      activeProducts
        .filter((p) => Boolean(p.specialCollection?.trim()) || p.categoryId === 'conjuntos')
        .slice(0, 4),
    [activeProducts],
  );

  const bestSellerProducts = useMemo(() => {
    if (!hasSalesHistory) return [];
    return [...activeProducts]
      .filter((p) => (p.salesCount ?? 0) > 0)
      .sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0))
      .slice(0, 4);
  }, [activeProducts, hasSalesHistory]);

  const realEarringShowcase = useMemo(
    () =>
      REAL_EARRING_MODELS.map((model) => {
        const liveMatch = activeProducts.find(
          (p) =>
            p.id === model.suggestedProductId ||
            p.sku === `VA-${model.modelCode}` ||
            p.imageUrl === model.studioImageUrl,
        );
        return { model, liveMatch };
      }),
    [activeProducts],
  );

  const filteredCatalogProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = activeProducts.filter((product) => {
      if (collectionTab === 'destaques' && !product.featured) return false;
      if (collectionTab === 'novidades' && !product.isNew) return false;
      if (collectionTab === 'sugestoes_proprietaria' && !product.isOwnerSuggestion) return false;
      if (
        collectionTab === 'colecoes_especiais' &&
        !product.specialCollection?.trim() &&
        product.categoryId !== 'conjuntos'
      ) {
        return false;
      }
      if (collectionTab === 'promocoes' && !isProductOnPromotion(product)) return false;
      if (collectionTab === 'mais_vendidos' && (product.salesCount ?? 0) <= 0) return false;

      if (selectedCategoryId !== 'all') {
        if (selectedCategoryId === 'promocoes') {
          if (!isProductOnPromotion(product)) return false;
        } else if (product.categoryId !== selectedCategoryId) {
          return false;
        }
      }

      if (onlyAvailable && (isPricePending(product) || product.stock <= 0)) return false;
      if (onlyPromotions && !isProductOnPromotion(product)) return false;

      if (priceRange === 'ate_5000' && (isPricePending(product) || product.priceAoa > 5000)) return false;
      if (
        priceRange === '5000_10000' &&
        (isPricePending(product) || product.priceAoa < 5000 || product.priceAoa > 10000)
      ) {
        return false;
      }
      if (priceRange === 'acima_10000' && (isPricePending(product) || product.priceAoa <= 10000)) return false;

      if (q) {
        const matches =
          product.name.toLowerCase().includes(q) ||
          (product.sku ?? '').toLowerCase().includes(q) ||
          product.categoryName.toLowerCase().includes(q) ||
          product.description.toLowerCase().includes(q) ||
          product.material.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'menor_preco') {
      sorted.sort((a, b) => a.priceAoa - b.priceAoa);
    } else if (sortBy === 'maior_preco') {
      sorted.sort((a, b) => b.priceAoa - a.priceAoa);
    } else if (sortBy === 'populares' && hasSalesHistory) {
      sorted.sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0));
    } else {
      sorted.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
    }
    return sorted;
  }, [
    activeProducts,
    collectionTab,
    selectedCategoryId,
    onlyAvailable,
    onlyPromotions,
    priceRange,
    searchQuery,
    sortBy,
    hasSalesHistory,
  ]);

  const benefits = [
    {
      icon: HeartHandshake,
      title: 'Atendimento personalizado',
      detail: 'Ajuda dedicada para escolher cada peça ao seu estilo.',
    },
    {
      icon: ShieldCheck,
      title: 'Compra simples',
      detail: 'Pagamento claro em Kz via Multicaixa Express ou dinheiro físico.',
    },
    {
      icon: MessageCircle,
      title: 'Suporte pelo WhatsApp',
      detail: `Contacto direto no ${BRAND_INFO.whatsappDisplay}.`,
    },
    {
      icon: Gift,
      title: 'Embalagem especial',
      detail: 'Cada pedido segue cuidado e pronto a oferecer.',
    },
  ];

  const resetAllFilters = () => {
    onChangeCollectionTab('todos');
    onSelectCategoryId('all');
    onSearchChange('');
    setPriceRange('all');
    setOnlyAvailable(false);
    setOnlyPromotions(false);
    setSortBy('recentes');
  };

  const renderSkeletonGrid = (count: number, colsClass: string) => (
    <div className={colsClass}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden"
        >
          <div className="aspect-4/3 bg-[#EBD5C1]/35 vass-shimmer" />
          <div className="p-5 space-y-3">
            <div className="h-3 w-24 bg-[#EBD5C1]/45 rounded vass-shimmer" />
            <div className="h-5 w-3/4 bg-[#EBD5C1]/45 rounded vass-shimmer" />
            <div className="h-4 w-28 bg-[#EBD5C1]/45 rounded vass-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );

  const renderEmptyCollectionState = () => (
    <motion.div
      variants={fadeInUp}
      initial="hidden"
      animate="visible"
      className="bg-white border border-[#EBD5C1] rounded-2xl p-10 sm:p-14 text-center space-y-5 max-w-3xl mx-auto"
    >
      <div className="w-12 h-12 rounded-full bg-[#FAF5EF] border border-[#EBD5C1] text-[#C49343] flex items-center justify-center mx-auto">
        <Sparkles className="w-5 h-5" />
      </div>
      <div className="space-y-2">
        <h3 className="font-display text-2xl font-semibold text-[#11100F]">
          Coleção em atualização na boutique
        </h3>
        <p className="text-sm text-[#50382D] max-w-lg mx-auto leading-relaxed">
          Neste momento estamos a preparar novas peças no catálogo oficial da VASS-ACESSÓRIOS.
          Fale connosco pelo WhatsApp para conhecer as novidades disponíveis na Caála ou volte em
          breve para explorar a coleção.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <a
          href={buildWhatsAppContactUrl(
            'Olá VASS-ACESSÓRIOS! Gostaria de conhecer a coleção disponível na boutique.',
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Conhecer Coleção via WhatsApp</span>
        </a>
      </div>
    </motion.div>
  );

  const filterStateKey = `${collectionTab}-${selectedCategoryId}-${priceRange}-${sortBy}-${onlyAvailable}-${onlyPromotions}`;

  return (
    <div className="space-y-16 pb-20">
      {/* HERO CINEMATOGRÁFICA & BENEFÍCIOS — exibidos na página inicial */}
      {mode === 'home' && (
        <section className="relative overflow-hidden border-b border-[#EBD5C1] bg-[#FAF5EF]">
          <HeroCinematicSlider
            storeSettings={storeSettings}
            onNavigate={onNavigate}
            onOpenCatalogWithCategory={onOpenCatalogWithCategory}
          />

          {/* Faixa de Benefícios — exatos 4 itens */}
          <div className="bg-white border-t border-[#EBD5C1]">
            <motion.div
              variants={staggerGrid}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
            >
              {benefits.map((item) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    variants={staggerItem}
                    key={item.title}
                    className="flex items-start gap-3"
                  >
                    <div className="p-2 rounded-lg bg-[#FAF5EF] text-[#C49343] shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#11100F]">{item.title}</p>
                      <p className="text-xs text-[#50382D] mt-0.5">{item.detail}</p>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        </section>
      )}

      {/* CATEGORIAS DINÂMICAS COM FOTOGRAFIA PRÓPRIA */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                Explore por Estilo
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] mt-1">
                Categorias da Boutique
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('produtos')}
              className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors whitespace-nowrap"
            >
              Ver Todo o Catálogo
            </button>
          </div>

          <motion.div
            variants={staggerGrid}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-4"
          >
            {[...categories]
              .filter(
                (cat) =>
                  cat.active && (cat.id !== 'promocoes' || promoProducts.length > 0),
              )
              .sort((a, b) => a.displayOrder - b.displayOrder)
              .map((cat) => (
                <motion.button
                  variants={staggerItem}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  key={cat.id}
                  type="button"
                  onClick={() => onOpenCatalogWithCategory(cat.id)}
                  className="group bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden text-left hover:border-[#C49343] transition-colors"
                >
                  <div className="aspect-4/3 bg-[#FAF5EF] overflow-hidden">
                    <SafeImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      fallbackTitle={cat.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                    />
                  </div>
                  <div className="p-3 text-center">
                    <p className="text-xs font-semibold text-[#11100F] group-hover:text-[#C49343] transition-colors truncate">
                      {cat.name}
                    </p>
                  </div>
                </motion.button>
              ))}
          </motion.div>
        </section>
      )}

      {/* SECÇÃO EDITORIAL REAL: NOVAS PEÇAS, NOVOS ENCANTOS */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#EBD5C1] pb-5">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#C49343] font-semibold">
                Fotografias Reais da Boutique · Caála, Huambo
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#11100F] mt-1">
                NOVAS PEÇAS, NOVOS ENCANTOS
              </h2>
              <p className="text-sm text-[#50382D] mt-1 max-w-2xl">
                Sete modelos de brincos e argolas fotografados diretamente na boutique. Peças
                ainda sem preço confirmado apresentam disponibilidade por consulta direta no
                WhatsApp.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCatalogWithCategory('brincos')}
              className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors shrink-0"
            >
              <span>Ver Brincos no Catálogo</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>

          <motion.div
            variants={staggerGrid}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {realEarringShowcase.map(({ model, liveMatch }) => {
              if (liveMatch) {
                return (
                  <motion.div variants={staggerItem} key={model.modelCode}>
                    <ProductCard product={liveMatch} onSelectProduct={onSelectProduct} />
                  </motion.div>
                );
              }
              const hoverSecondary = model.alternateStudioImageUrl || model.macroDetailImageUrl;
              const inquiryUrl = buildWhatsAppProductInquiryUrl({
                name: model.provisionalVisualTitle,
                sku: `VA-${model.modelCode}`,
                priceLabel: PRICE_PENDING_LABEL,
                quantity: 1,
                whatsappPhone: storeSettings?.whatsapp,
              });
              return (
                <motion.article
                  variants={staggerItem}
                  key={model.modelCode}
                  className="group bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:shadow-sm hover:border-[#C49343]/60"
                >
                  <div>
                    <div className="relative aspect-4/3 overflow-hidden bg-[#FAF5EF]">
                      <SafeImage
                        src={model.studioImageUrl}
                        alt={model.provisionalVisualTitle}
                        fallbackTitle={model.provisionalVisualTitle}
                        className="w-full h-full object-cover transition-all duration-500 ease-out group-hover:scale-[1.03] group-hover:opacity-0"
                      />
                      <SafeImage
                        src={hoverSecondary}
                        alt={`${model.provisionalVisualTitle} — detalhe`}
                        fallbackTitle={model.provisionalVisualTitle}
                        className="absolute inset-0 w-full h-full object-cover opacity-0 scale-[1.01] transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-[1.04]"
                      />
                    </div>

                    <div className="p-5 space-y-2">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#50382D]">
                        <span className="uppercase tracking-[0.14em] font-semibold text-[#7A5114]">
                          {model.categoryName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Fotografia real</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#11100F]">{model.modelCode}</span>
                      </p>

                      <h3 className="font-display text-lg font-semibold text-[#11100F] leading-snug">
                        {model.provisionalVisualTitle}
                      </h3>

                      <p className="text-xs text-[#50382D] line-clamp-2 leading-relaxed">
                        {model.visualSummary}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-[#EBD5C1]/60 flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-[#50382D]">
                      {PRICE_PENDING_LABEL}
                    </p>
                    <a
                      href={inquiryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-semibold hover:bg-[#50382D] transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#E5BD70]" />
                      <span>Consultar</span>
                    </a>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        </section>
      )}

      {/* PÁGINA INICIAL: DESTAQUES / NOVIDADES / PROMOÇÕES REAIS OU ESTADO VAZIO */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#EBD5C1] pb-5">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                Curadoria VASS-ACESSÓRIOS
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#11100F] mt-1">
                Produtos em Destaque
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('produtos')}
              className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
            >
              <span>Explorar Todos os Produtos</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-white border border-[#991B1B]/30 text-sm text-[#991B1B]">
              Não foi possível ligar ao catálogo em tempo real ({error}).
            </div>
          )}

          {loading ? (
            renderSkeletonGrid(3, 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6')
          ) : activeProducts.length === 0 ? (
            renderEmptyCollectionState()
          ) : (
            <div className="space-y-14">
              <motion.div
                variants={staggerGrid}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.1 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
              >
                {(featuredProducts.length > 0 ? featuredProducts : activeProducts.slice(0, 6)).map(
                  (product) => (
                    <motion.div variants={staggerItem} key={product.id}>
                      <ProductCard product={product} onSelectProduct={onSelectProduct} />
                    </motion.div>
                  ),
                )}
              </motion.div>

              {newProducts.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                        Recém-Chegadas
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#11100F] mt-1">
                        Novidades
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCollectionTab('novidades');
                        onSelectCategoryId('all');
                        onNavigate('produtos');
                      }}
                      className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
                    >
                      Ver Novidades
                    </button>
                  </div>
                  <motion.div
                    variants={staggerGrid}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.1 }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
                  >
                    {newProducts.map((product) => (
                      <motion.div variants={staggerItem} key={product.id}>
                        <ProductCard product={product} onSelectProduct={onSelectProduct} />
                      </motion.div>
                    ))}
                  </motion.div>
                </div>
              )}

              {promoProducts.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#991B1B] font-semibold">
                        Oportunidades da Boutique
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#11100F] mt-1">
                        Promoções
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCollectionTab('promocoes');
                        onSelectCategoryId('all');
                        onNavigate('produtos');
                      }}
                      className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
                    >
                      Ver Promoções
                    </button>
                  </div>
                  <motion.div
                    variants={staggerGrid}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.1 }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
                  >
                    {promoProducts.map((product) => (
                      <motion.div variants={staggerItem} key={product.id}>
                        <ProductCard product={product} onSelectProduct={onSelectProduct} />
                      </motion.div>
                    ))}
                  </motion.div>
                </div>
              )}

              {ownerSuggestionProducts.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                        Curadoria Pessoal
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#11100F] mt-1">
                        Sugestões da Proprietária
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCollectionTab('sugestoes_proprietaria');
                        onSelectCategoryId('all');
                        onNavigate('produtos');
                      }}
                      className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
                    >
                      Ver Sugestões
                    </button>
                  </div>
                  <motion.div
                    variants={staggerGrid}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.1 }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
                  >
                    {ownerSuggestionProducts.map((product) => (
                      <motion.div variants={staggerItem} key={product.id}>
                        <ProductCard product={product} onSelectProduct={onSelectProduct} />
                      </motion.div>
                    ))}
                  </motion.div>
                </div>
              )}

              {specialCollectionProducts.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                        Edições Selecionadas
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#11100F] mt-1">
                        Coleções Especiais
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCollectionTab('colecoes_especiais');
                        onSelectCategoryId('all');
                        onNavigate('produtos');
                      }}
                      className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
                    >
                      Ver Coleções Especiais
                    </button>
                  </div>
                  <motion.div
                    variants={staggerGrid}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.1 }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
                  >
                    {specialCollectionProducts.map((product) => (
                      <motion.div variants={staggerItem} key={product.id}>
                        <ProductCard product={product} onSelectProduct={onSelectProduct} />
                      </motion.div>
                    ))}
                  </motion.div>
                </div>
              )}

              {hasSalesHistory && bestSellerProducts.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                        Preferidas das Clientes
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#11100F] mt-1">
                        Mais Vendidos
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeCollectionTab('mais_vendidos');
                        onSelectCategoryId('all');
                        onNavigate('produtos');
                      }}
                      className="text-xs font-semibold text-[#11100F] hover:text-[#C49343] transition-colors"
                    >
                      Ver Mais Vendidos
                    </button>
                  </div>
                  <motion.div
                    variants={staggerGrid}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.1 }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
                  >
                    {bestSellerProducts.map((product) => (
                      <motion.div variants={staggerItem} key={product.id}>
                        <ProductCard product={product} onSelectProduct={onSelectProduct} />
                      </motion.div>
                    ))}
                  </motion.div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* BANNER PROMOCIONAL EDITORIAL & EMBALAGEM (HOME) */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <motion.div
            variants={fadeInUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.18 }}
            className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
          >
            <div className="lg:col-span-7 aspect-16/9 lg:aspect-auto bg-[#FAF5EF] overflow-hidden">
              <SafeImage
                src={storeSettings?.publishedPromoBannerUrl || VISUAL_ASSETS.bannerPromocoes}
                alt="Campanha promocional VASS-ACESSÓRIOS"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-center space-y-4">
              <p className="text-xs uppercase tracking-[0.2em] text-[#7A5114] font-semibold">
                {promoProducts.length > 0 ? 'Seleção de Temporada' : 'Curadoria VASS-ACESSÓRIOS'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F]">
                {promoProducts.length > 0
                  ? 'Descubra Peças e Promoções Reais'
                  : 'Peças Reais em Caála, Huambo'}
              </h2>
              <p className="text-sm text-[#50382D] leading-relaxed">
                {promoProducts.length > 0
                  ? 'Cada peça publicada na loja apresenta disponibilidade real e preço transparente em Kz.'
                  : 'Consulte diretamente a nossa seleção fotografada na boutique. Preços e disponibilidade são confirmados com total transparência em Kz.'}
              </p>
              <div className="pt-1 flex flex-wrap gap-3">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => {
                    onChangeCollectionTab(promoProducts.length > 0 ? 'promocoes' : 'todos');
                    onSelectCategoryId('all');
                    onNavigate('produtos');
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-semibold hover:bg-[#50382D] transition-colors"
                >
                  {promoProducts.length > 0 ? 'Ver Promoções' : 'Explorar Catálogo'}
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onNavigate('sobre')}
                  className="px-5 py-2.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] transition-colors"
                >
                  Sobre a Boutique
                </motion.button>
              </div>
            </div>
          </motion.div>
        </section>
      )}

      {/* MODO CATÁLOGO COMPLETO (MENU PRODUTOS) */}
      {mode === 'catalog' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#EBD5C1] pb-6">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                Catálogo Oficial · Caála, Huambo
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#11100F] mt-1">
                Produtos VASS-ACESSÓRIOS
              </h1>
              <p className="text-sm text-[#50382D] mt-1">
                Preços oficiais em Kz sincronizados diretamente com o inventário da boutique.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative sm:w-72">
                <Search className="w-4 h-4 text-[#50382D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Nome, categoria ou descrição..."
                  aria-label="Pesquisar produtos no catálogo"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowFiltersMobile((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-xs font-semibold text-[#11100F]"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#C49343]" />
                <span>Filtros & Ordenação</span>
              </button>
            </div>
          </div>

          {/* Coleções com transição animada de aba ativa */}
          <div
            role="tablist"
            aria-label="Coleções do catálogo"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {(
              [
                { id: 'todos', label: 'Todos os produtos' },
                { id: 'destaques', label: 'Destaques' },
                { id: 'novidades', label: 'Novidades' },
                { id: 'sugestoes_proprietaria', label: 'Sugestões da proprietária' },
                { id: 'colecoes_especiais', label: 'Coleções especiais' },
                ...(hasSalesHistory ? [{ id: 'mais_vendidos', label: 'Mais vendidos' }] : []),
                ...(promoProducts.length > 0 ? [{ id: 'promocoes', label: 'Promoções' }] : []),
              ] as Array<{ id: CatalogCollectionTab; label: string }>
            ).map((tabItem) => {
              const active = collectionTab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeCollectionTab(tabItem.id)}
                  className={`relative px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-white'
                      : 'bg-white border border-[#EBD5C1] text-[#50382D] hover:text-[#11100F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="catalog-collection-tab"
                      transition={{ duration: 0.22, ease: LUXURY_EASE }}
                      className="absolute inset-0 rounded-lg bg-[#11100F]"
                    />
                  )}
                  <span className="relative z-10">{tabItem.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Barra lateral de Filtros */}
            <aside
              className={`lg:col-span-3 bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-6 ${
                showFiltersMobile ? 'block' : 'hidden lg:block'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#EBD5C1] pb-3">
                <h2 className="font-display text-lg font-semibold text-[#11100F]">Filtros</h2>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-medium text-[#C49343] hover:underline"
                >
                  Limpar tudo
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#50382D]">
                  Categoria
                </label>
                <select
                  value={selectedCategoryId}
                  onChange={(e) => onSelectCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                >
                  <option value="all">Todas as categorias</option>
                  {[...categories]
                    .filter(
                      (cat) =>
                        cat.active && (cat.id !== 'promocoes' || promoProducts.length > 0),
                    )
                    .sort((a, b) => a.displayOrder - b.displayOrder)
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#50382D]">
                  Intervalo de Preços (Kz)
                </label>
                <select
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value as PriceRangeFilter)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                >
                  <option value="all">Qualquer preço</option>
                  <option value="ate_5000">Até 5.000 Kz</option>
                  <option value="5000_10000">5.000 Kz – 10.000 Kz</option>
                  <option value="acima_10000">Acima de 10.000 Kz</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#50382D]">
                  Ordenar por
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="menor_preco">Menor preço</option>
                  <option value="maior_preco">Maior preço</option>
                  {hasSalesHistory && <option value="populares">Mais populares</option>}
                </select>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#EBD5C1] text-xs text-[#11100F]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                    className="accent-[#C49343]"
                  />
                  <span>Apenas disponíveis em stock</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyPromotions}
                    onChange={(e) => setOnlyPromotions(e.target.checked)}
                    className="accent-[#C49343]"
                  />
                  <span>Apenas peças em promoção</span>
                </label>
              </div>
            </aside>

            {/* Grelha de Produtos com transições entre coleções/categorias */}
            <div className="lg:col-span-9 space-y-4">
              {error && (
                <div className="p-4 rounded-xl bg-white border border-[#991B1B]/30 text-sm text-[#991B1B]">
                  Não foi possível carregar o catálogo em tempo real ({error}).
                </div>
              )}

              {loading ? (
                renderSkeletonGrid(6, 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6')
              ) : activeProducts.length === 0 ? (
                renderEmptyCollectionState()
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={filterStateKey}
                    variants={tabPanelTransition}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="space-y-4"
                  >
                    {filteredCatalogProducts.length === 0 ? (
                      <div className="bg-white border border-[#EBD5C1] rounded-2xl p-12 text-center space-y-3">
                        <h2 className="font-display text-xl font-semibold text-[#11100F]">
                          Nenhuma peça corresponde aos filtros atuais
                        </h2>
                        <p className="text-sm text-[#50382D]">
                          Limpe a pesquisa ou ajuste a categoria e o intervalo de preços para ver
                          mais peças da coleção.
                        </p>
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
                        >
                          Ver Todos os Produtos
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-[#50382D] tabular-nums">
                          A apresentar {filteredCatalogProducts.length} peça(s) do catálogo oficial
                        </p>
                        <motion.div
                          variants={staggerGrid}
                          initial="hidden"
                          animate="visible"
                          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6"
                        >
                          {filteredCatalogProducts.map((product) => (
                            <motion.div variants={staggerItem} key={product.id}>
                              <ProductCard product={product} onSelectProduct={onSelectProduct} />
                            </motion.div>
                          ))}
                        </motion.div>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default BoutiquePage;
