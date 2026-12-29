import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { pageTransition } from './animations/motionPresets';
import { CartDrawer } from './components/CartDrawer';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import {
  isAuthorizedAdminEmail,
  isAuthorizedAdminUidForEmail,
} from './config/admins';
import { getStorefrontUrl } from './config/api';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider, useCart } from './contexts/CartContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { ToastProvider } from './contexts/ToastContext';
import { useBoutiqueCatalog } from './hooks/useBoutiqueCatalog';
import { BoutiqueLayout } from './layouts/BoutiqueLayout';
import {
  buildAdminPathname,
  buildPublicPathname,
  evaluateAdminAccess,
  parseAppPathname,
  resolveAdminRedirectPathname,
  type AdminSection,
} from './router/routes';
import { AppErrorBoundary } from './security/ErrorBoundary';
import type { AppRoute, CatalogCollectionTab, Product } from './types';
import { clearControlledReloadAttempt, lazyWithRetry } from './utils/lazyImport';

const LazyAdminPage =
  import.meta.env.VITE_APP_TARGET === 'store'
    ? null
    : lazyWithRetry(() => import('./pages/AdminPage'), 'AdminPage');
const LazyBoutiquePage =
  import.meta.env.VITE_APP_TARGET === 'admin'
    ? null
    : lazyWithRetry(
        () => import('./pages/BoutiquePage').then((m) => ({ default: m?.BoutiquePage })),
        'BoutiquePage',
      );
const LazyProductDetailPage =
  import.meta.env.VITE_APP_TARGET === 'admin'
    ? null
    : lazyWithRetry(
        () => import('./pages/ProductDetailPage').then((m) => ({ default: m?.ProductDetailPage })),
        'ProductDetailPage',
      );
const LazyAboutPage =
  import.meta.env.VITE_APP_TARGET === 'admin'
    ? null
    : lazyWithRetry(
        () => import('./pages/AboutContactPages').then((m) => ({ default: m?.AboutPage })),
        'AboutPage',
      );
const LazyContactPage =
  import.meta.env.VITE_APP_TARGET === 'admin'
    ? null
    : lazyWithRetry(
        () => import('./pages/AboutContactPages').then((m) => ({ default: m?.ContactPage })),
        'ContactPage',
      );
const LazyAccountPage =
  import.meta.env.VITE_APP_TARGET === 'admin'
    ? null
    : lazyWithRetry(
        () => import('./pages/AccountPage').then((m) => ({ default: m?.AccountPage })),
        'AccountPage',
      );

function AdminLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#FAF5EF] flex items-center justify-center px-4">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#C49343] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs uppercase tracking-[0.2em] text-[#50382D]">
          A carregar painel administrativo...
        </p>
      </div>
    </div>
  );
}

function PublicLoadingFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-xs uppercase tracking-[0.2em] text-[#50382D]">
      A carregar...
    </div>
  );
}

function BoutiqueAppRouter() {
  const { authReady, user, backendAdminVerified } = useAuth();
  const initialUrl = useMemo(() => parseAppPathname(window.location.pathname), []);

  const [appMode, setAppMode] = useState<'public' | 'admin'>(
    import.meta.env.VITE_APP_TARGET === 'admin'
      ? 'admin'
      : import.meta.env.VITE_APP_TARGET === 'store'
        ? 'public'
        : initialUrl.appMode,
  );
  const [publicRoute, setPublicRoute] = useState<AppRoute>(initialUrl.publicRoute);
  const [adminSection, setAdminSection] = useState<AdminSection>(initialUrl.adminSection);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(initialUrl.productId);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [collectionTab, setCollectionTab] = useState<CatalogCollectionTab>('todos');

  const {
    categories,
    products,
    storeSettings,
    loading,
    error,
    isUsingLiveFirestore,
    hasFirestoreCategories,
    reload,
  } = useBoutiqueCatalog();
  const { syncCatalogProducts, openDrawerToStep } = useCart();

  useEffect(() => {
    if (import.meta.env.VITE_APP_TARGET !== 'admin') {
      syncCatalogProducts(products);
    }
  }, [products, syncCatalogProducts]);

  useEffect(() => {
    if (
      import.meta.env.VITE_APP_TARGET !== 'admin' &&
      initialUrl.appMode === 'public' &&
      initialUrl.cartStep
    ) {
      openDrawerToStep(initialUrl.cartStep);
    }
  }, [initialUrl, openDrawerToStep]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  useEffect(() => {
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (appMode === 'admin' || import.meta.env.VITE_APP_TARGET === 'admin') {
      document.title = 'Painel Administrativo — VASS-ACESSÓRIOS';
      robotsMeta?.setAttribute('content', 'noindex, nofollow');
      return;
    }
    robotsMeta?.setAttribute('content', 'index, follow');
    const titleByRoute: Record<AppRoute, string> = {
      boutique: 'VASS-ACESSÓRIOS — Elegância em cada detalhe',
      produtos: 'Catálogo de Bijuterias — VASS-ACESSÓRIOS',
      produto: activeProduct
        ? `${activeProduct.name} — VASS-ACESSÓRIOS`
        : 'Detalhes da Peça — VASS-ACESSÓRIOS',
      sobre: 'Sobre a Boutique — VASS-ACESSÓRIOS',
      contactos: 'Contactos & Encomendas — VASS-ACESSÓRIOS',
      conta: 'Minha Conta — VASS-ACESSÓRIOS',
    };
    document.title = titleByRoute[publicRoute] || 'VASS-ACESSÓRIOS — Elegância em cada detalhe';
  }, [appMode, publicRoute, activeProduct]);

  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseAppPathname(window.location.pathname);
      setAppMode(
        import.meta.env.VITE_APP_TARGET === 'admin'
          ? 'admin'
          : import.meta.env.VITE_APP_TARGET === 'store'
            ? 'public'
            : parsed.appMode,
      );
      setPublicRoute(parsed.publicRoute);
      setAdminSection(parsed.adminSection);
      if (parsed.productId) {
        setSelectedProductId(parsed.productId);
      }
      if (
        import.meta.env.VITE_APP_TARGET !== 'admin' &&
        parsed.appMode === 'public' &&
        parsed.cartStep
      ) {
        openDrawerToStep(parsed.cartStep);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [openDrawerToStep]);

  useEffect(() => {
    if (import.meta.env.VITE_APP_TARGET === 'store' || appMode !== 'admin') return;
    const accessDecision = evaluateAdminAccess({
      authReady,
      hasUser: Boolean(user),
      emailVerified: Boolean(user?.emailVerified),
      isAuthorizedEmail: isAuthorizedAdminEmail(user?.email),
      isUidAllowlisted: isAuthorizedAdminUidForEmail(user?.uid, user?.email),
      backendVerified: backendAdminVerified,
    });
    const nextStorageKey = 'vass_admin_next_path';
    const currentPath = window.location.pathname;
    const redirectTarget = resolveAdminRedirectPathname({
      pathname: currentPath,
      accessDecision,
    });

    if (
      accessDecision === 'unauthenticated' &&
      redirectTarget === '/admin/login' &&
      currentPath !== '/admin' &&
      currentPath !== '/admin/' &&
      currentPath !== '/admin/login'
    ) {
      try {
        window.sessionStorage.setItem(nextStorageKey, currentPath);
      } catch {
        // Ignora indisponibilidade de sessionStorage
      }
    }

    if (accessDecision === 'granted' && (currentPath === '/admin/login' || currentPath === '/admin' || currentPath === '/admin/')) {
      let savedNext: string | null = null;
      try {
        savedNext = window.sessionStorage.getItem(nextStorageKey);
        if (savedNext) window.sessionStorage.removeItem(nextStorageKey);
      } catch {
        savedNext = null;
      }
      if (savedNext && savedNext.startsWith('/admin/') && savedNext !== '/admin/login') {
        const parsedNext = parseAppPathname(savedNext);
        const canonicalNext = buildAdminPathname(parsedNext.adminSection);
        if (window.location.pathname !== canonicalNext) {
          window.history.replaceState({}, '', canonicalNext);
        }
        setAdminSection(parsedNext.adminSection);
        return;
      }
    }

    if (redirectTarget && currentPath !== redirectTarget) {
      window.history.replaceState({}, '', redirectTarget);
      const parsed = parseAppPathname(redirectTarget);
      setAdminSection(parsed.adminSection);
    }
  }, [appMode, authReady, user, backendAdminVerified]);

  const navigatePublic = useCallback(
    (route: AppRoute, options?: { productId?: string | null }) => {
      if (import.meta.env.VITE_APP_TARGET === 'admin') {
        const storefrontUrl = getStorefrontUrl();
        const targetPath = buildPublicPathname(route, options);
        window.location.assign(`${storefrontUrl}${targetPath}`);
        return;
      }
      const targetPath = buildPublicPathname(route, options);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setAppMode('public');
      setPublicRoute(route);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const handleAdminSectionChange = useCallback((section: AdminSection) => {
    const targetPath = buildAdminPathname(section);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setAppMode('admin');
    setAdminSection(section);
  }, []);

  const handleSearchSubmit = () => {
    navigatePublic('produtos');
  };

  const handleOpenCatalogWithCategory = (categoryId: string) => {
    if (categoryId === 'promocoes') {
      setCollectionTab('promocoes');
      setSelectedCategoryId('all');
    } else {
      setCollectionTab('todos');
      setSelectedCategoryId(categoryId);
    }
    navigatePublic('produtos');
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    navigatePublic('produto', { productId: product.id });
  };

  const handleBackToCatalog = (categoryId?: string) => {
    if (categoryId) {
      handleOpenCatalogWithCategory(categoryId);
      return;
    }
    navigatePublic('produtos');
  };

  // APLICAÇÃO ADMINISTRATIVA COMPLETAMENTE INDEPENDENTE (/admin/* ou Worker vass-acessorios-admin)
  if (
    LazyAdminPage &&
    (import.meta.env.VITE_APP_TARGET === 'admin' || appMode === 'admin')
  ) {
    return (
      <Suspense fallback={<AdminLoadingFallback />}>
        <motion.div
          key="admin-shell"
          variants={pageTransition}
          initial="hidden"
          animate="visible"
        >
          <LazyAdminPage
            categories={categories}
            products={products}
            isUsingLiveFirestore={isUsingLiveFirestore}
            hasFirestoreCategories={hasFirestoreCategories}
            initialSection={adminSection}
            onSectionChange={handleAdminSectionChange}
            onReloadCatalog={reload}
            onNavigateToStorefront={() => navigatePublic('boutique')}
          />
        </motion.div>
      </Suspense>
    );
  }

  // LOJA PÚBLICA EXCLUSIVA PARA CLIENTES (SEM CÓDIGO OU REFERÊNCIAS ADMINISTRATIVAS)
  return (
    <BoutiqueLayout
      activeRoute={publicRoute}
      storeSettings={storeSettings}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onSearchSubmit={handleSearchSubmit}
      onNavigate={(route) => navigatePublic(route)}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={publicRoute === 'produto' ? `produto-${selectedProductId ?? 'none'}` : publicRoute}
          variants={pageTransition}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          <Suspense fallback={<PublicLoadingFallback />}>
            {(publicRoute === 'boutique' || publicRoute === 'produtos') && LazyBoutiquePage && (
              <LazyBoutiquePage
                mode={publicRoute === 'produtos' ? 'catalog' : 'home'}
                categories={categories}
                products={products}
                storeSettings={storeSettings}
                loading={loading}
                error={error}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedCategoryId={selectedCategoryId}
                onSelectCategoryId={setSelectedCategoryId}
                collectionTab={collectionTab}
                onChangeCollectionTab={setCollectionTab}
                onSelectProduct={handleSelectProduct}
                onOpenCatalogWithCategory={handleOpenCatalogWithCategory}
                onNavigate={(route) => navigatePublic(route)}
              />
            )}

            {publicRoute === 'produto' && LazyProductDetailPage && (
              <LazyProductDetailPage
                product={activeProduct}
                allProducts={products}
                storeSettings={storeSettings}
                onBackToCatalog={handleBackToCatalog}
                onSelectProduct={handleSelectProduct}
              />
            )}

            {publicRoute === 'sobre' && LazyAboutPage && (
              <LazyAboutPage onNavigate={(route) => navigatePublic(route)} />
            )}
            {publicRoute === 'contactos' && LazyContactPage && (
              <LazyContactPage storeSettings={storeSettings} />
            )}
            {publicRoute === 'conta' && LazyAccountPage && (
              <LazyAccountPage storeSettings={storeSettings} />
            )}
          </Suspense>
        </motion.div>
      </AnimatePresence>

      <FavoritesDrawer products={products} onSelectProduct={handleSelectProduct} />
      <CartDrawer storeSettings={storeSettings} />
    </BoutiqueLayout>
  );
}

export default function App() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      clearControlledReloadAttempt();
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AuthProvider>
            <FavoritesProvider>
              <CartProvider>
                <BoutiqueAppRouter />
              </CartProvider>
            </FavoritesProvider>
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
