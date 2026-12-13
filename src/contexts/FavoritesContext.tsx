import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Product } from '../types';
import { useToast } from './ToastContext';

const FAVORITES_STORAGE_KEY = 'vass_acessorios_favorites_v1';

interface FavoritesContextValue {
  favoriteIds: string[];
  totalFavorites: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  isFavorite: (productId: string) => boolean;
  toggleFavorite: (product: Product) => void;
  clearFavorites: () => void;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { pushToast } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteIds]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const isFavorite = useCallback(
    (productId: string) => favoriteIds.includes(productId),
    [favoriteIds],
  );

  const toggleFavorite = useCallback(
    (product: Product) => {
      setFavoriteIds((prev) => {
        const exists = prev.includes(product.id);
        if (exists) {
          pushToast({
            type: 'info',
            title: `${product.name} removido dos favoritos`,
          });
          return prev.filter((id) => id !== product.id);
        }
        pushToast({
          type: 'success',
          title: `${product.name} guardado nos favoritos`,
        });
        return [...prev, product.id];
      });
    },
    [pushToast],
  );

  const clearFavorites = useCallback(() => setFavoriteIds([]), []);

  return (
    <FavoritesContext.Provider
      value={{
        favoriteIds,
        totalFavorites: favoriteIds.length,
        isDrawerOpen,
        openDrawer,
        closeDrawer,
        isFavorite,
        toggleFavorite,
        clearFavorites,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites deve ser utilizado dentro de FavoritesProvider.');
  }
  return ctx;
}
