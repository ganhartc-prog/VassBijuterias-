export type VassAppTarget = 'unified' | 'store' | 'admin';

function readViteEnv(key: string): string | undefined {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return metaEnv?.[key];
}

export function getAppTarget(): VassAppTarget {
  const raw = readViteEnv('VITE_APP_TARGET');
  if (raw === 'store' || raw === 'admin') {
    return raw;
  }
  return 'unified';
}

export function getApiBaseUrl(): string {
  const raw = readViteEnv('VITE_API_BASE_URL');
  if (!raw) return '';
  return raw.trim().replace(/\/+$/, '');
}

export function getApiUrl(endpointPath: string): string {
  const normalizedPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

export function getStorefrontUrl(): string {
  const raw = readViteEnv('VITE_STOREFRONT_URL');
  if (raw && /^https?:\/\//i.test(raw.trim())) {
    return raw.trim().replace(/\/+$/, '');
  }
  return 'https://vass-acessorios.pages.dev';
}
