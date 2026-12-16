import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  CreditCard,
  Database,
  ExternalLink,
  FolderKanban,
  Gem,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Palette,
  RefreshCw,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LUXURY_EASE,
  drawerBackdrop,
  drawerSlideLeft,
  tabPanelTransition,
} from '../animations/motionPresets';
import { BrandLogoSvg } from '../assets/BrandLogos';
import { SafeImage } from '../components/SafeImage';
import { AdminAdminsTab } from '../components/admin/AdminAdminsTab';
import { AdminAssetsLibraryTab } from '../components/admin/AdminAssetsLibraryTab';
import { AdminAuthGate } from '../components/admin/AdminAuthGate';
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab';
import { AdminCustomersTab } from '../components/admin/AdminCustomersTab';
import { AdminDashboardTab } from '../components/admin/AdminDashboardTab';
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab';
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab';
import { AdminProductsTab } from '../components/admin/AdminProductsTab';
import { AdminSecurityTab } from '../components/admin/AdminSecurityTab';
import { AdminSettingsAndProfileTab } from '../components/admin/AdminSettingsAndProfileTab';
import { AdminStockTab } from '../components/admin/AdminStockTab';
import {
  AdminVisualCatalogTab,
  type StudioHandoffPayload,
} from '../components/admin/AdminVisualCatalogTab';
import { AdminVisualIdentityTab } from '../components/admin/AdminVisualIdentityTab';
import { VassCreativeStudio } from '../components/admin/VassCreativeStudio';
import { isAuthorizedAdminEmail } from '../config/admins';
import { BRAND_INFO, VISUAL_ASSETS } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { evaluateAdminAccess, type AdminSection } from '../router/routes';
import {
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  fetchStockMovementsAdmin,
  fetchStoreSettings,
  seedInitialCatalogAdmin,
} from '../services/boutiqueService';
import type {
  Category,
  Order,
  Product,
  StockMovement,
  StoreSettings,
  UserProfile,
} from '../types';

interface AdminPageProps {
  categories: Category[];
  products: Product[];
  isUsingLiveFirestore: boolean;
  initialSection?: AdminSection;
  onSectionChange?: (section: AdminSection) => void;
  onReloadCatalog: () => Promise<void>;
  onNavigateToStorefront: () => void;
}

type SidebarGroupId = 'gestao' | 'criatividade' | 'sistema';

interface SidebarSectionItem {
  id: AdminSection;
  group: SidebarGroupId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_GROUPS: Array<{ id: SidebarGroupId; title: string }> = [
  { id: 'gestao', title: 'GESTÃO' },
  { id: 'criatividade', title: 'CRIATIVIDADE' },
  { id: 'sistema', title: 'SISTEMA' },
];

const SECTION_META: SidebarSectionItem[] = [
  {
    id: 'dashboard',
    group: 'gestao',
    label: 'Dashboard',
    shortLabel: 'Painel',
    subtitle: 'Indicadores reais de vendas, encomendas e stock.',
    icon: LayoutDashboard,
  },
  {
    id: 'produtos',
    group: 'gestao',
    label: 'Produtos',
    shortLabel: 'Produtos',
    subtitle: 'Catálogo, fotografias, preços, promoções e destaques.',
    icon: Gem,
  },
  {
    id: 'catalogo-visual',
    group: 'gestao',
    label: 'Catálogo Visual',
    shortLabel: 'Visual',
    subtitle: 'GESTÃO DO CATÁLOGO VISUAL — Originais, edição WebP, aprovação e publicação.',
    icon: ImageIcon,
  },
  {
    id: 'categorias',
    group: 'gestao',
    label: 'Categorias',
    shortLabel: 'Categ.',
    subtitle: 'Organização de categorias e imagens exibidas na boutique.',
    icon: FolderKanban,
  },
  {
    id: 'encomendas',
    group: 'gestao',
    label: 'Encomendas',
    shortLabel: 'Pedidos',
    subtitle: 'Fluxo de estados, entregas e histórico auditável.',
    icon: ShoppingBag,
  },
  {
    id: 'clientes',
    group: 'gestao',
    label: 'Clientes',
    shortLabel: 'Clientes',
    subtitle: 'Perfis registados, contactos e histórico de compras.',
    icon: Users,
  },
  {
    id: 'stock',
    group: 'gestao',
    label: 'Stock',
    shortLabel: 'Stock',
    subtitle: 'Entradas, saídas, ajustes e alertas de reposição.',
    icon: Boxes,
  },
  {
    id: 'pagamentos',
    group: 'gestao',
    label: 'Pagamentos',
    shortLabel: 'Pagam.',
    subtitle: 'Multicaixa Express e dinheiro físico com conferência manual.',
    icon: CreditCard,
  },
  {
    id: 'identidade-visual',
    group: 'criatividade',
    label: 'Identidade Visual',
    shortLabel: 'Ident.',
    subtitle: 'Edição em rascunho privado, publicação controlada e vetores SVG.',
    icon: Palette,
  },
  {
    id: 'marketing-studio',
    group: 'criatividade',
    label: 'Marketing Studio IA',
    shortLabel: 'Studio',
    subtitle: 'VASS CREATIVE STUDIO — Transforma cada peça numa experiência visual.',
    icon: Sparkles,
  },
  {
    id: 'assets',
    group: 'criatividade',
    label: 'Biblioteca de Assets',
    shortLabel: 'Assets',
    subtitle: 'Materiais aprovados, rascunhos privados e associação direta a produtos.',
    icon: ImageIcon,
  },
  {
    id: 'configuracoes',
    group: 'sistema',
    label: 'Configurações',
    shortLabel: 'Def.',
    subtitle: 'Perfil da proprietária, loja, entregas e armazenamento.',
    icon: Settings2,
  },
  {
    id: 'administradores',
    group: 'sistema',
    label: 'Gestão de administradores',
    shortLabel: 'Admins',
    subtitle: 'Lista centralizada de contas autorizadas para gestão.',
    icon: UserCog,
  },
  {
    id: 'seguranca',
    group: 'sistema',
    label: 'Segurança',
    shortLabel: 'Segur.',
    subtitle: 'Sessão administrativa, validação no servidor e proteção ativa.',
    icon: ShieldCheck,
  },
];

export function AdminPage({
  categories,
  products,
  isUsingLiveFirestore,
  initialSection = 'dashboard',
  onSectionChange,
  onReloadCatalog,
  onNavigateToStorefront,
}: AdminPageProps) {
  const { authReady, user, profile, isAdmin, backendAdminVerified, signOut } = useAuth();
  const { pushToast } = useToast();

  const [activeSection, setActiveSection] = useState<AdminSection>(initialSection);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [stockFocusProductId, setStockFocusProductId] = useState<string | null>(null);
  const [studioHandoff, setStudioHandoff] = useState<StudioHandoffPayload | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const accessDecision = evaluateAdminAccess({
    authReady,
    hasUser: Boolean(user),
    emailVerified: Boolean(user?.emailVerified),
    isAuthorizedEmail: isAuthorizedAdminEmail(user?.email),
    backendVerified: backendAdminVerified,
  });

  const loadAdminWorkspace = useCallback(async () => {
    if (!isAdmin || accessDecision !== 'granted') return;
    setLoadingData(true);
    try {
      const [liveOrders, liveMovements, liveUsers, liveSettings] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchStockMovementsAdmin(),
        fetchAllUsersAdmin(),
        fetchStoreSettings(),
      ]);
      setOrders(liveOrders);
      setMovements(liveMovements);
      setUsers(liveUsers);
      if (liveSettings) {
        setStoreSettings(liveSettings);
      }
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Erro ao carregar dados administrativos.';
      pushToast({ type: 'error', title: 'Erro no painel', description: msg });
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin, accessDecision, pushToast]);

  useEffect(() => {
    void loadAdminWorkspace();
  }, [loadAdminWorkspace]);

  const handleRefreshAll = async () => {
    await Promise.all([onReloadCatalog(), loadAdminWorkspace()]);
    pushToast({ type: 'info', title: 'Dados sincronizados com o Firestore' });
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalogAdmin();
      await Promise.all([onReloadCatalog(), loadAdminWorkspace()]);
      pushToast({
        type: 'success',
        title: 'Catálogo base gravado no Firestore',
        description: 'Categorias, peças iniciais e configurações oficiais estão ativas.',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Falha ao inicializar catálogo.';
      pushToast({ type: 'error', title: 'Erro ao inicializar', description: msg });
    } finally {
      setSeeding(false);
    }
  };

  const pendingOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'nova' ||
          o.status === 'aguardando_confirmacao' ||
          o.status === 'aguardando_pagamento' ||
          o.status === 'pendente',
      ).length,
    [orders],
  );

  const lowStockThreshold = storeSettings?.lowStockThreshold ?? 5;
  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= lowStockThreshold).length,
    [products, lowStockThreshold],
  );

  const ownerDisplayName =
    profile?.displayName || user?.displayName || 'Administração VASS';

  if (accessDecision !== 'granted' || !user) {
    return (
      <div className="min-h-screen bg-[#FAF5EF]">
        <AdminAuthGate onBackToStore={onNavigateToStorefront} />
      </div>
    );
  }

  const currentMeta =
    SECTION_META.find((s) => s.id === activeSection) ?? SECTION_META[0];
  const currentGroupTitle =
    SIDEBAR_GROUPS.find((g) => g.id === currentMeta.group)?.title ?? 'GESTÃO';

  const handleSelectSection = (section: AdminSection) => {
    setActiveSection(section);
    onSectionChange?.(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpToStock = (productId: string) => {
    setStockFocusProductId(productId);
    handleSelectSection('stock');
  };

  const mobileBottomSections = SECTION_META.filter((s) =>
    ['dashboard', 'produtos', 'encomendas', 'marketing-studio', 'configuracoes'].includes(s.id),
  );

  const renderSidebarNavigation = (compactMobile = false) => (
    <div className="space-y-5">
      {SIDEBAR_GROUPS.map((group) => {
        const items = SECTION_META.filter((item) => item.group === group.id);
        return (
          <div key={group.id} className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E5BD70]/75 pb-1">
              {group.title}
            </p>
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#11100F] font-semibold'
                      : 'text-[#EBD5C1] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={compactMobile ? 'admin-mobile-drawer-active' : 'admin-sidebar-active'}
                      transition={{ duration: 0.2, ease: LUXURY_EASE }}
                      className="absolute inset-0 rounded-xl bg-[#C49343]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? 'text-[#11100F]' : 'text-[#E5BD70]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'encomendas' && pendingOrdersCount > 0 && (
                    <span
                      className={`relative z-10 text-[11px] font-semibold tabular-nums ${
                        isActive ? 'text-[#11100F]' : 'text-[#E5BD70]'
                      }`}
                    >
                      {pendingOrdersCount}
                    </span>
                  )}
                  {item.id === 'stock' && lowStockCount > 0 && (
                    <span
                      className={`relative z-10 text-[11px] font-semibold tabular-nums ${
                        isActive ? 'text-[#11100F]' : 'text-[#E5BD70]'
                      }`}
                    >
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF5EF] text-[#11100F] flex flex-col lg:flex-row">
      {/* Sidebar Desktop Preto & Dourado com 3 Secções */}
      <aside className="hidden lg:flex w-68 shrink-0 bg-[#11100F] text-white flex-col justify-between border-r border-[#C49343]/25 sticky top-0 h-screen">
        <div className="p-5 space-y-6 overflow-y-auto">
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <BrandLogoSvg variant="emblem" className="h-9 w-auto shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold tracking-wide truncate">
                {storeSettings?.brandName || BRAND_INFO.name}
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#E5BD70]">
                Painel Administrativo
              </p>
            </div>
          </div>

          <nav aria-label="Navegação administrativa">{renderSidebarNavigation(false)}</nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3 bg-black/30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full overflow-hidden border border-[#C49343] shrink-0">
              <SafeImage
                src={VISUAL_ASSETS.adminOwnerPortrait}
                alt={ownerDisplayName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{ownerDisplayName}</p>
              <p className="text-[11px] text-[#EBD5C1]/80 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#EBD5C1] hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 text-[#E5BD70]" />
            <span>Terminar sessão</span>
          </button>
        </div>
      </aside>

      {/* Cabeçalho Mobile Compacto */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#11100F] text-white px-4 flex items-center justify-between border-b border-[#C49343]/25">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg text-[#EBD5C1] hover:bg-white/10 transition-colors"
            aria-label="Abrir menu administrativo"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandLogoSvg variant="emblem" className="h-7 w-auto shrink-0" />
          <span className="font-display text-sm font-semibold truncate">
            {currentMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            className="p-2 rounded-lg text-[#E5BD70] hover:bg-white/10 transition-colors"
            aria-label="Atualizar dados"
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onNavigateToStorefront}
            className="p-2 rounded-lg text-[#EBD5C1] hover:bg-white/10 transition-colors"
            aria-label="Abrir loja pública"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Menu Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            key="admin-mobile-backdrop"
            variants={drawerBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="lg:hidden fixed inset-0 z-50 flex bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div
              variants={drawerSlideLeft}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-76 max-w-[86vw] bg-[#11100F] text-white h-full flex flex-col justify-between p-5 shadow-2xl"
            >
              <div className="space-y-5 overflow-y-auto pr-1">
                <div className="flex items-center justify-between pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <BrandLogoSvg variant="emblem" className="h-8 w-auto" />
                    <div>
                      <p className="font-display text-sm font-semibold">{BRAND_INFO.name}</p>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#E5BD70]">
                        Administração
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg text-[#EBD5C1] hover:bg-white/10"
                    aria-label="Fechar menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav aria-label="Navegação administrativa mobile">
                  {renderSidebarNavigation(true)}
                </nav>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateToStorefront();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-white/15 text-xs font-medium text-[#EBD5C1] hover:bg-white/10 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#E5BD70]" />
                  <span>Abrir Loja Pública</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 transition-colors"
                >
                  <LogOut className="w-4 h-4 text-[#E5BD70]" />
                  <span>Terminar sessão</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conteúdo Principal com Header Administrativo Dedicado */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header Desktop Dedicado da Administração */}
        <header className="hidden lg:flex items-center justify-between gap-4 px-8 h-16 bg-white border-b border-[#EBD5C1] sticky top-0 z-20">
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#50382D] font-medium">
              <Lock className="w-3.5 h-3.5 text-[#C49343]" />
              <span>{currentGroupTitle}</span>
            </span>
            <span className="text-[#EBD5C1]">/</span>
            <span className="font-semibold text-[#11100F]">{currentMeta.label}</span>
          </div>

          <div className="flex items-center gap-2.5">
            {!isUsingLiveFirestore && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedCatalog()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{seeding ? 'A gravar...' : 'Inicializar Catálogo Base'}</span>
              </button>
            )}
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => void handleRefreshAll()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </motion.button>
            <button
              type="button"
              onClick={onNavigateToStorefront}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#C49343]" />
              <span>Loja Pública</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-20 lg:pb-12">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="border-b border-[#EBD5C1] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#C49343]">
                  {storeSettings?.location || BRAND_INFO.location} · Área Administrativa
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] mt-0.5">
                  {currentMeta.label}
                </h1>
                <p className="text-xs sm:text-sm text-[#50382D] mt-0.5">
                  {currentMeta.subtitle}
                </p>
              </div>
              {!isUsingLiveFirestore && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedCatalog()}
                  className="lg:hidden inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C49343] text-white text-xs font-semibold"
                >
                  <Database className="w-4 h-4" />
                  <span>{seeding ? 'A gravar...' : 'Inicializar Catálogo Base'}</span>
                </button>
              )}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                variants={tabPanelTransition}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {activeSection === 'dashboard' && (
                  <AdminDashboardTab
                    ownerName={ownerDisplayName}
                    orders={orders}
                    products={products}
                    lowStockThreshold={lowStockThreshold}
                    onGoToTab={(target) => handleSelectSection(target)}
                  />
                )}

                {activeSection === 'produtos' && (
                  <AdminProductsTab
                    categories={categories}
                    products={products}
                    isUsingLiveFirestore={isUsingLiveFirestore}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    lowStockThreshold={lowStockThreshold}
                    onReloadCatalog={onReloadCatalog}
                    onJumpToStock={handleJumpToStock}
                  />
                )}

                {activeSection === 'catalogo-visual' && (
                  <AdminVisualCatalogTab
                    categories={categories}
                    products={products}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    onReloadCatalog={onReloadCatalog}
                    onSendToMarketingStudio={(payload) => {
                      setStudioHandoff(payload);
                      handleSelectSection('marketing-studio');
                    }}
                  />
                )}

                {activeSection === 'categorias' && (
                  <AdminCategoriesTab
                    categories={categories}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    onReloadCatalog={onReloadCatalog}
                  />
                )}

                {activeSection === 'encomendas' && (
                  <AdminOrdersTab
                    orders={orders}
                    loading={loadingData}
                    onOrdersChanged={async () => {
                      await Promise.all([onReloadCatalog(), loadAdminWorkspace()]);
                    }}
                  />
                )}

                {activeSection === 'clientes' && (
                  <AdminCustomersTab users={users} orders={orders} />
                )}

                {activeSection === 'stock' && (
                  <AdminStockTab
                    products={products}
                    movements={movements}
                    lowStockThreshold={lowStockThreshold}
                    preselectedProductId={stockFocusProductId}
                    onReloadAll={async () => {
                      await Promise.all([onReloadCatalog(), loadAdminWorkspace()]);
                    }}
                  />
                )}

                {activeSection === 'pagamentos' && (
                  <AdminPaymentsTab
                    orders={orders}
                    storeSettings={storeSettings}
                    onOrdersChanged={async () => {
                      await Promise.all([onReloadCatalog(), loadAdminWorkspace()]);
                    }}
                    onGoToSettings={() => handleSelectSection('configuracoes')}
                  />
                )}

                {activeSection === 'identidade-visual' && (
                  <AdminVisualIdentityTab
                    storeSettings={storeSettings}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    onSettingsSaved={(next) => setStoreSettings(next)}
                    onReloadCatalog={onReloadCatalog}
                  />
                )}

                {activeSection === 'marketing-studio' && (
                  <VassCreativeStudio
                    products={products}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    incomingAsset={studioHandoff}
                    onReloadCatalog={onReloadCatalog}
                  />
                )}

                {activeSection === 'assets' && (
                  <AdminAssetsLibraryTab
                    products={products}
                    storageProvider={storeSettings?.storageProvider || 'local_server'}
                    onReloadCatalog={onReloadCatalog}
                  />
                )}

                {activeSection === 'configuracoes' && (
                  <AdminSettingsAndProfileTab
                    storeSettings={storeSettings}
                    categories={categories}
                    products={products}
                    orders={orders}
                    movements={movements}
                    onSettingsSaved={(next) => setStoreSettings(next)}
                  />
                )}

                {activeSection === 'administradores' && <AdminAdminsTab />}

                {activeSection === 'seguranca' && <AdminSecurityTab />}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Barra Inferior Mobile Compacta */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-[#EBD5C1] grid grid-cols-5"
        aria-label="Atalhos administrativos mobile"
      >
        {mobileBottomSections.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
                isActive ? 'text-[#C49343] font-semibold' : 'text-[#50382D]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="admin-mobile-active"
                  transition={{ duration: 0.2, ease: LUXURY_EASE }}
                  className="absolute top-0 inset-x-3 h-[2px] bg-[#C49343] rounded-full"
                />
              )}
              <Icon className="w-4 h-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
export default AdminPage;
