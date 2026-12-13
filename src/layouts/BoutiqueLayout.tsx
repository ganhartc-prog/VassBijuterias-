import React, { useEffect, useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LUXURY_EASE,
  TRANSITION_PRESETS,
  staggerGrid,
  staggerItem,
} from '../animations/motionPresets';
import { BrandLogoSvg } from '../assets/BrandLogos';
import { BRAND_INFO } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useFavorites } from '../contexts/FavoritesContext';
import type { AppRoute, StoreSettings } from '../types';
import { buildWhatsAppContactUrl } from '../utils/formatters';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface BoutiqueLayoutProps {
  activeRoute: AppRoute;
  storeSettings?: StoreSettings | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export function BoutiqueLayout({
  activeRoute,
  storeSettings,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onNavigate,
  children,
}: BoutiqueLayoutProps) {
  const { totalItems, openDrawer: openCart } = useCart();
  const { totalFavorites, openDrawer: openFavorites } = useFavorites();
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const primaryNavItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'boutique', label: 'Início' },
    { id: 'produtos', label: 'Produtos' },
    { id: 'sobre', label: 'Sobre' },
    { id: 'contactos', label: 'Contactos' },
  ];

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
    setSearchOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF5EF] text-[#11100F]">
      <OfflineIndicator />
      {/* Header Editorial com comportamento adaptativo no scroll */}
      <header
        className={`sticky top-0 z-40 border-b transition-all duration-300 ${
          scrolled
            ? 'bg-white/95 backdrop-blur-md border-[#EBD5C1] shadow-xs'
            : 'bg-[#FAF5EF]/95 backdrop-blur-sm border-[#EBD5C1]/80'
        }`}
      >
        <div
          className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 lg:gap-8 transition-[height] duration-300 ${
            scrolled ? 'h-14' : 'h-16'
          }`}
        >
          {/* Zona 1: Logótipo VA + Nome VASS-ACESSÓRIOS */}
          <button
            type="button"
            onClick={() => handleNavClick('boutique')}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group"
          >
            <BrandLogoSvg
              variant="emblem"
              className="h-8 w-auto shrink-0 transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <span className="font-display text-lg font-semibold tracking-tight text-[#11100F] group-hover:text-[#C49343] transition-colors">
              {storeSettings?.brandName || 'VASS-ACESSÓRIOS'}
            </span>
          </button>

          {/* Zona 2: Menu Principal com indicador animado de página ativa */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#50382D]"
          >
            {primaryNavItems.map((item) => {
              const active =
                activeRoute === item.id ||
                (item.id === 'produtos' && activeRoute === 'produto');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                    active ? 'text-[#11100F] font-semibold' : 'hover:text-[#11100F]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="boutique-nav-indicator"
                      transition={TRANSITION_PRESETS.layoutIndicator}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C49343] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Pesquisa, Favoritos, Conta, Carrinho & Menu Mobile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={`p-2 rounded-lg transition-colors ${
                searchOpen
                  ? 'bg-white text-[#11100F]'
                  : 'text-[#50382D] hover:text-[#11100F] hover:bg-white'
              }`}
              aria-label="Pesquisar produtos"
              aria-expanded={searchOpen}
            >
              <Search className="w-4 h-4" />
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={openFavorites}
              className="relative inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-[#50382D] hover:text-[#11100F] hover:bg-white transition-colors whitespace-nowrap"
              aria-label="Abrir favoritos"
            >
              <Heart className="w-4 h-4 text-[#C49343]" />
              <motion.span
                key={totalFavorites}
                initial={{ scale: 0.85, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.2, ease: LUXURY_EASE }}
                className="hidden sm:inline text-xs font-medium tabular-nums"
              >
                ({totalFavorites})
              </motion.span>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => handleNavClick('conta')}
              className={`hidden sm:inline-flex p-2 rounded-lg transition-colors ${
                activeRoute === 'conta'
                  ? 'bg-white text-[#C49343]'
                  : 'text-[#50382D] hover:text-[#11100F] hover:bg-white'
              }`}
              aria-label={user ? 'Minha conta' : 'Iniciar sessão'}
            >
              <User className="w-4 h-4" />
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={openCart}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#11100F] text-white text-xs font-medium hover:bg-[#50382D] transition-colors whitespace-nowrap shrink-0"
              aria-label="Abrir carrinho"
            >
              <ShoppingBag className="w-4 h-4 text-[#E5BD70]" />
              <span className="hidden sm:inline">Carrinho</span>
              <motion.span
                key={totalItems}
                initial={{ scale: 0.8, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.22, ease: LUXURY_EASE }}
                className="tabular-nums text-[#E5BD70]"
              >
                ({totalItems})
              </motion.span>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-[#EBD5C1] text-[#11100F] hover:bg-white transition-colors"
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </motion.button>
          </div>
        </div>

        {/* Barra de pesquisa expansível animada */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: LUXURY_EASE }}
              className="border-t border-[#EBD5C1] bg-white px-4 sm:px-6 lg:px-8 py-3"
            >
              <form
                onSubmit={handleHeaderSearchSubmit}
                className="max-w-2xl mx-auto flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#50382D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Pesquisar por nome, categoria ou descrição..."
                    className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors whitespace-nowrap"
                >
                  Pesquisar
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Menu Mobile animado */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: LUXURY_EASE }}
              className="md:hidden border-t border-[#EBD5C1] bg-white px-4 py-4 space-y-3 shadow-lg"
            >
              <form onSubmit={handleHeaderSearchSubmit} className="flex items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Pesquisar peças..."
                  className="flex-1 px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#11100F] text-white text-xs font-medium"
                >
                  Buscar
                </button>
              </form>

              <motion.div
                variants={staggerGrid}
                initial="hidden"
                animate="visible"
                className="space-y-1"
              >
                {primaryNavItems.map((item) => {
                  const active = activeRoute === item.id;
                  return (
                    <motion.button
                      variants={staggerItem}
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#FAF5EF] text-[#C49343] font-semibold'
                          : 'text-[#11100F] hover:bg-[#FAF5EF]'
                      }`}
                    >
                      {item.label}
                    </motion.button>
                  );
                })}
                <motion.button
                  variants={staggerItem}
                  type="button"
                  onClick={() => handleNavClick('conta')}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#11100F] hover:bg-[#FAF5EF]"
                >
                  {user ? 'Minha Conta' : 'Entrar com Google'}
                </motion.button>
                <div className="pt-2 px-1">
                  <PWAInstallButton />
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#EBD5C1] bg-white text-[#50382D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-4">
            <BrandLogoSvg variant="horizontal" className="h-14 w-auto" />
            <p className="font-editorial italic text-lg text-[#11100F]">
              {storeSettings?.slogan || BRAND_INFO.slogan}
            </p>
            <p className="text-sm leading-relaxed max-w-md">
              Boutique de bijuterias e acessórios femininos dedicada a realçar a beleza angolana
              com curadoria cuidada, atendimento próximo e embalagens especiais.
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <h3 className="font-display text-base font-semibold text-[#11100F]">
              Atendimento & Localização
            </h3>
            <p>{storeSettings?.location || BRAND_INFO.location}</p>
            <p>
              <a
                href={buildWhatsAppContactUrl(undefined, storeSettings?.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#11100F] font-medium hover:text-[#C49343] transition-colors"
              >
                WhatsApp: {storeSettings?.whatsapp || BRAND_INFO.whatsappDisplay}
              </a>
            </p>
            <p>
              <a
                href={`mailto:${storeSettings?.contactEmail || BRAND_INFO.email}`}
                className="hover:text-[#C49343] transition-colors"
              >
                {storeSettings?.contactEmail || BRAND_INFO.email}
              </a>
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <h3 className="font-display text-base font-semibold text-[#11100F]">
              Boutique
            </h3>
            <p>Moeda oficial: {BRAND_INFO.currencySymbol} ({BRAND_INFO.currencyCode})</p>
            <p>Multicaixa Express · Dinheiro Físico</p>
            <div className="pt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium">
              <button
                type="button"
                onClick={() => handleNavClick('boutique')}
                className="hover:text-[#C49343] transition-colors"
              >
                Início
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('produtos')}
                className="hover:text-[#C49343] transition-colors"
              >
                Produtos
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('sobre')}
                className="hover:text-[#C49343] transition-colors"
              >
                Sobre
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('contactos')}
                className="hover:text-[#C49343] transition-colors"
              >
                Contactos
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('conta')}
                className="hover:text-[#C49343] transition-colors"
              >
                Minha Conta
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-[#EBD5C1]/70 py-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#50382D]">
          <p>© {new Date().getFullYear()} VASS-ACESSÓRIOS. Caála, Huambo, Angola.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <PWAInstallButton compact />
            <p>Elegância em cada detalhe · Venda de Bijuterias</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
