import { useCallback, useEffect, useState } from 'react';
import { INITIAL_CATEGORIES } from '../config/brand';
import {
  fetchCategories,
  fetchProducts,
  fetchStoreSettings,
} from '../services/boutiqueService';
import type { Category, Product, StoreSettings } from '../types';

export function useBoutiqueCatalog() {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [isUsingLiveFirestore, setIsUsingLiveFirestore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [liveCategories, liveProducts, liveSettings] = await Promise.all([
        fetchCategories(),
        fetchProducts(),
        fetchStoreSettings().catch(() => null),
      ]);

      setCategories(liveCategories.length > 0 ? liveCategories : INITIAL_CATEGORIES);
      setProducts(liveProducts);
      setStoreSettings(liveSettings);
      setIsUsingLiveFirestore(liveProducts.length > 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar catálogo.';
      setError(msg);
      setCategories(INITIAL_CATEGORIES);
      setProducts([]);
      setIsUsingLiveFirestore(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    categories,
    products,
    storeSettings,
    isUsingLiveFirestore,
    loading,
    error,
    reload,
  };
}
