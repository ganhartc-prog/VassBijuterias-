import React from 'react';

export const DYNAMIC_IMPORT_RELOAD_KEY = 'vass_chunk_reload_at';
export const DYNAMIC_IMPORT_RELOAD_COOLDOWN_MS = 30_000;

const DYNAMIC_IMPORT_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
  /failed to load module script/i,
  /cannot read properties of undefined \(reading 'default'\)/i,
  /módulo dinâmico inválido/i,
];

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name || '';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const raw = (error as { message?: unknown }).message;
    return typeof raw === 'string' ? raw : '';
  }
  return '';
}

export function isDynamicImportError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'ChunkLoadError') {
    return true;
  }
  const message = extractErrorMessage(error);
  if (!message) {
    return false;
  }
  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function createChunkLoadError(message: string): Error {
  const err = new Error(message);
  err.name = 'ChunkLoadError';
  return err;
}

export function validateLazyModule<T extends React.ComponentType<any>>(
  mod: unknown,
  chunkName?: string,
): { default: T } {
  const label = chunkName ? ` (${chunkName})` : '';
  if (!mod || typeof mod !== 'object' || !('default' in mod)) {
    throw createChunkLoadError(
      `Módulo dinâmico inválido${label}: exportação default ausente ou indefinida.`,
    );
  }
  const exported = (mod as { default?: unknown }).default;
  const isValidComponent =
    typeof exported === 'function' ||
    (typeof exported === 'object' && exported !== null && '$$typeof' in exported);
  if (!isValidComponent) {
    throw createChunkLoadError(
      `Módulo dinâmico inválido${label}: componente React inválido na propriedade default.`,
    );
  }
  return mod as { default: T };
}

function resolveSessionStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function canAttemptControlledReload(
  nowMs = Date.now(),
  storage?: Storage | null,
): boolean {
  const targetStorage = resolveSessionStorage(storage);
  if (!targetStorage) {
    return false;
  }
  try {
    const raw = targetStorage.getItem(DYNAMIC_IMPORT_RELOAD_KEY);
    if (!raw) {
      return true;
    }
    const lastAttempt = Number(raw);
    if (!Number.isFinite(lastAttempt)) {
      return true;
    }
    return nowMs - lastAttempt > DYNAMIC_IMPORT_RELOAD_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markControlledReloadAttempt(
  nowMs = Date.now(),
  storage?: Storage | null,
): void {
  const targetStorage = resolveSessionStorage(storage);
  if (!targetStorage) {
    return;
  }
  try {
    targetStorage.setItem(DYNAMIC_IMPORT_RELOAD_KEY, String(nowMs));
  } catch {
    // Ignore storage quota/private mode errors cleanly
  }
}

export function clearControlledReloadAttempt(storage?: Storage | null): void {
  const targetStorage = resolveSessionStorage(storage);
  if (!targetStorage) {
    return;
  }
  try {
    targetStorage.removeItem(DYNAMIC_IMPORT_RELOAD_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function purgeStaleServiceWorkerCaches(): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if ('caches' in window) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(
        cacheKeys
          .filter((key) => key.startsWith('workbox-precache') || key.startsWith('vass-'))
          .map((key) => window.caches.delete(key).catch(() => false)),
      );
    }
  } catch {
    // Ignore Cache Storage restrictions
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.update().catch(() => undefined)));
    }
  } catch {
    // Ignore SW update check errors
  }
}

export async function attemptControlledChunkReload(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }
  if (!canAttemptControlledReload()) {
    return false;
  }
  markControlledReloadAttempt();
  await Promise.race([
    purgeStaleServiceWorkerCaches(),
    new Promise<void>((resolve) => setTimeout(resolve, 1200)),
  ]);
  window.location.reload();
  return true;
}

export async function retryDynamicImport<T>(
  factory: () => Promise<T>,
  retries = 1,
  retryDelayMs = 350,
  chunkName?: string,
): Promise<T> {
  const runOnce = async (): Promise<T> => {
    const resolved = await factory();
    if (resolved === undefined || resolved === null) {
      throw createChunkLoadError(
        `Módulo dinâmico inválido${chunkName ? ` (${chunkName})` : ''}: módulo devolveu valor indefinido.`,
      );
    }
    return resolved;
  };

  try {
    return await runOnce();
  } catch (firstError) {
    if (!isDynamicImportError(firstError)) {
      throw firstError;
    }

    console.warn(
      `[VASS LazyImport] Falha ao carregar módulo${chunkName ? ` (${chunkName})` : ''}, a tentar novamente...`,
      firstError,
    );

    let lastError: unknown = firstError;
    for (let attempt = 0; attempt < retries; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      try {
        return await runOnce();
      } catch (retryError) {
        lastError = retryError;
        if (!isDynamicImportError(retryError)) {
          throw retryError;
        }
      }
    }

    const reloaded = await attemptControlledChunkReload();
    if (reloaded) {
      // Keep Suspense mounted briefly while the single controlled browser reload happens.
      return await new Promise<T>(() => {});
    }

    console.error(
      `[VASS LazyImport] Recuperação esgotada${chunkName ? ` (${chunkName})` : ''}:`,
      lastError,
    );
    throw lastError;
  }
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  chunkName?: string,
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    retryDynamicImport(
      async () => validateLazyModule<T>(await factory(), chunkName),
      1,
      350,
      chunkName,
    ),
  );
}
