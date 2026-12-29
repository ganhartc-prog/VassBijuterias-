import { getAppTarget, type VassAppTarget } from '../config/api.ts';
import type { AppRoute } from '../types';

export type AdminSection =
  | 'dashboard'
  | 'produtos'
  | 'catalogo-visual'
  | 'categorias'
  | 'encomendas'
  | 'clientes'
  | 'stock'
  | 'pagamentos'
  | 'identidade-visual'
  | 'marketing-studio'
  | 'assets'
  | 'configuracoes'
  | 'administradores'
  | 'seguranca';

const ADMIN_SECTION_ALIASES: Record<string, AdminSection> = {
  dashboard: 'dashboard',
  produtos: 'produtos',
  'catalogo-visual': 'catalogo-visual',
  'galeria-visual': 'catalogo-visual',
  categorias: 'categorias',
  encomendas: 'encomendas',
  clientes: 'clientes',
  stock: 'stock',
  pagamentos: 'pagamentos',
  'identidade-visual': 'identidade-visual',
  identidade: 'identidade-visual',
  'marketing-studio': 'marketing-studio',
  studio: 'marketing-studio',
  assets: 'assets',
  'biblioteca-assets': 'assets',
  configuracoes: 'configuracoes',
  administradores: 'administradores',
  seguranca: 'seguranca',
};

export interface ParsedAppUrl {
  appMode: 'public' | 'admin';
  publicRoute: AppRoute;
  adminSection: AdminSection;
  isAdminLoginPath: boolean;
  productId: string | null;
  cartStep: 'cart' | 'checkout' | null;
}

export function normalizePathname(pathname: string): string {
  const cleaned = pathname.trim().replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned.toLowerCase();
}

export function isAdminPathname(
  pathname: string,
  appTarget: VassAppTarget = getAppTarget(),
): boolean {
  if (appTarget === 'store') {
    return false;
  }
  if (appTarget === 'admin') {
    return true;
  }
  const norm = normalizePathname(pathname);
  return norm === '/admin' || norm.startsWith('/admin/');
}

function parseAdminSegment(rawSegment: string): {
  adminSection: AdminSection;
  isAdminLoginPath: boolean;
} {
  if (rawSegment === 'login') {
    return { adminSection: 'dashboard', isAdminLoginPath: true };
  }
  return {
    adminSection: ADMIN_SECTION_ALIASES[rawSegment] ?? 'dashboard',
    isAdminLoginPath: false,
  };
}

export function parseAppPathname(
  pathname: string,
  appTarget: VassAppTarget = getAppTarget(),
): ParsedAppUrl {
  const norm = normalizePathname(pathname);

  if (appTarget === 'admin') {
    const stripped = norm.startsWith('/admin/')
      ? norm.slice('/admin/'.length)
      : norm === '/admin'
        ? ''
        : norm.slice(1);
    const firstSegment = stripped.split('/')[0] ?? '';
    const { adminSection, isAdminLoginPath } = parseAdminSegment(firstSegment);
    return {
      appMode: 'admin',
      publicRoute: 'boutique',
      adminSection,
      isAdminLoginPath,
      productId: null,
      cartStep: null,
    };
  }

  if (appTarget !== 'store' && (norm === '/admin' || norm.startsWith('/admin/'))) {
    const rawSegment = norm === '/admin' ? '' : norm.slice('/admin/'.length).split('/')[0];
    const { adminSection, isAdminLoginPath } = parseAdminSegment(rawSegment);
    return {
      appMode: 'admin',
      publicRoute: 'boutique',
      adminSection,
      isAdminLoginPath,
      productId: null,
      cartStep: null,
    };
  }

  if (norm === '/carrinho') {
    return {
      appMode: 'public',
      publicRoute: 'boutique',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: 'cart',
    };
  }

  if (norm === '/checkout') {
    return {
      appMode: 'public',
      publicRoute: 'boutique',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: 'checkout',
    };
  }

  if (norm === '/produtos' || norm === '/categorias') {
    return {
      appMode: 'public',
      publicRoute: 'produtos',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: null,
    };
  }
  if (norm.startsWith('/produto/') || norm.startsWith('/produtos/')) {
    const prefix = norm.startsWith('/produtos/') ? '/produtos/' : '/produto/';
    const rawId = pathname.trim().slice(prefix.length).split('/')[0]?.trim() || null;
    return {
      appMode: 'public',
      publicRoute: rawId ? 'produto' : 'produtos',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: rawId,
      cartStep: null,
    };
  }
  if (norm === '/sobre') {
    return {
      appMode: 'public',
      publicRoute: 'sobre',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: null,
    };
  }
  if (norm === '/contactos') {
    return {
      appMode: 'public',
      publicRoute: 'contactos',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: null,
    };
  }
  if (norm === '/conta' || norm === '/minha-conta') {
    return {
      appMode: 'public',
      publicRoute: 'conta',
      adminSection: 'dashboard',
      isAdminLoginPath: false,
      productId: null,
      cartStep: null,
    };
  }

  return {
    appMode: 'public',
    publicRoute: 'boutique',
    adminSection: 'dashboard',
    isAdminLoginPath: false,
    productId: null,
    cartStep: null,
  };
}

export function buildPublicPathname(
  route: AppRoute,
  options?: { productId?: string | null },
): string {
  switch (route) {
    case 'produtos':
      return '/produtos';
    case 'produto':
      return options?.productId ? `/produto/${encodeURIComponent(options.productId)}` : '/produtos';
    case 'sobre':
      return '/sobre';
    case 'contactos':
      return '/contactos';
    case 'conta':
      return '/conta';
    case 'boutique':
    default:
      return '/';
  }
}

export function buildAdminPathname(
  section?: AdminSection,
  appTarget: VassAppTarget = getAppTarget(),
): string {
  const targetSection = section ?? 'dashboard';
  if (appTarget === 'admin') {
    return `/${targetSection}`;
  }
  return `/admin/${targetSection}`;
}

export type AdminAccessDecision =
  | 'loading'
  | 'unauthenticated'
  | 'email_unverified'
  | 'forbidden'
  | 'granted';

export function evaluateAdminAccess(params: {
  authReady: boolean;
  hasUser: boolean;
  emailVerified: boolean;
  isAuthorizedEmail: boolean;
  isUidAllowlisted?: boolean;
  backendVerified: boolean;
}): AdminAccessDecision {
  if (!params.authReady) return 'loading';
  if (!params.hasUser) return 'unauthenticated';
  if (!params.emailVerified && !params.isUidAllowlisted) return 'email_unverified';
  if (!params.isAuthorizedEmail || !params.backendVerified) return 'forbidden';
  return 'granted';
}

export function resolveAdminRedirectPathname(params: {
  pathname: string;
  accessDecision: AdminAccessDecision;
  appTarget?: VassAppTarget;
}): string | null {
  const appTarget = params.appTarget ?? getAppTarget();
  const norm = normalizePathname(params.pathname);

  if (appTarget === 'store' || !isAdminPathname(norm, appTarget)) {
    return null;
  }

  if (params.accessDecision === 'loading') {
    return null;
  }

  if (appTarget === 'admin') {
    if (params.accessDecision !== 'granted') {
      return norm === '/login' ? null : '/login';
    }
    if (norm === '/' || norm === '/login' || norm === '/admin' || norm === '/admin/login') {
      return '/dashboard';
    }
    const parsed = parseAppPathname(norm, 'admin');
    const canonical = buildAdminPathname(parsed.adminSection, 'admin');
    return norm === canonical ? null : canonical;
  }

  if (params.accessDecision !== 'granted') {
    return norm === '/admin/login' ? null : '/admin/login';
  }

  if (norm === '/admin' || norm === '/admin/login') {
    return '/admin/dashboard';
  }

  const parsed = parseAppPathname(norm, appTarget);
  const canonical = buildAdminPathname(parsed.adminSection, appTarget);
  return norm === canonical ? null : canonical;
}
