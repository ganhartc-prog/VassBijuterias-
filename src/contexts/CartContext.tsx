import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CartItem, Product } from '../types';
import { isPricePending } from '../utils/formatters';
import { useToast } from './ToastContext';

const CART_STORAGE_KEY = 'vass_acessorios_cart_v1';

interface CartContextValue {
  items: CartItem[];
  isDrawerOpen: boolean;
  drawerStep: 'cart' | 'checkout';
  totalItems: number;
  totalAoa: number;
  openDrawer: () => void;
  openDrawerToStep: (step: 'cart' | 'checkout') => void;
  setDrawerStep: (step: 'cart' | 'checkout') => void;
  closeDrawer: () => void;
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  syncCatalogProducts: (liveProducts: Product[]) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as CartItem[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerStep, setDrawerStep] = useState<'cart' | 'checkout'>('cart');
  const { pushToast } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const openDrawer = useCallback(() => {
    setDrawerStep('cart');
    setIsDrawerOpen(true);
  }, []);
  const openDrawerToStep = useCallback((nextStep: 'cart' | 'checkout') => {
    setDrawerStep(nextStep);
    setIsDrawerOpen(true);
  }, []);
  const closeDrawer = useCallback(() => {
    setIsDrawerOpen(false);
    setDrawerStep('cart');
  }, []);

  const addItem = useCallback(
    (product: Product, quantity = 1) => {
      if (isPricePending(product)) {
        pushToast({
          type: 'info',
          title: 'Preço sob confirmação',
          description: 'Consulte o valor e a disponibilidade desta peça diretamente pelo WhatsApp.',
        });
        return;
      }

      if (product.stock <= 0) {
        pushToast({
          type: 'error',
          title: 'Peça temporariamente esgotada',
          description: 'Pode consultar previsão de reposição pelo WhatsApp.',
        });
        return;
      }

      const maxStock = Math.min(20, product.stock);
      let reachedLimit = false;
      let added = false;

      setItems((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        if (existing) {
          const desired = existing.quantity + quantity;
          const clamped = Math.min(maxStock, desired);
          if (existing.quantity >= maxStock) {
            reachedLimit = true;
            return prev;
          }
          if (desired > maxStock) {
            reachedLimit = true;
          }
          added = true;
          return prev.map((item) =>
            item.product.id === product.id
              ? { ...item, product, quantity: clamped }
              : item,
          );
        }
        const initialQty = Math.min(maxStock, Math.max(1, quantity));
        if (quantity > maxStock) {
          reachedLimit = true;
        }
        added = true;
        return [...prev, { product, quantity: initialQty }];
      });

      if (reachedLimit && !added) {
        pushToast({
          type: 'info',
          title: 'Limite de stock atingido',
          description: `Apenas ${product.stock} unidade(s) disponíveis para esta peça.`,
        });
      } else if (reachedLimit) {
        pushToast({
          type: 'info',
          title: `${product.name} atualizado no carrinho`,
          description: `Ajustado ao máximo disponível em stock (${product.stock} un.).`,
        });
      } else {
        pushToast({
          type: 'success',
          title: `${product.name} adicionado ao carrinho`,
          description: 'Pode rever os seus artigos no carrinho.',
        });
      }
    },
    [pushToast],
  );

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const updateQuantity = useCallback(
    (productId: string, quantity: number) => {
      if (quantity <= 0) {
        setItems((prev) => prev.filter((item) => item.product.id !== productId));
        return;
      }
      setItems((prev) =>
        prev.map((item) => {
          if (item.product.id !== productId) return item;
          const maxStock = Math.min(20, Math.max(0, item.product.stock));
          if (maxStock === 0) return item;
          const nextQty = Math.min(maxStock, Math.round(quantity));
          if (quantity > maxStock) {
            pushToast({
              type: 'info',
              title: 'Stock máximo disponível atingido',
              description: `${item.product.name} tem ${item.product.stock} unidade(s) em stock.`,
            });
          }
          return { ...item, quantity: nextQty };
        }),
      );
    },
    [pushToast],
  );

  const syncCatalogProducts = useCallback((liveProducts: Product[]) => {
    if (liveProducts.length === 0) return;
    setItems((prev) =>
      prev
        .map((item) => {
          const fresh = liveProducts.find((p) => p.id === item.product.id);
          if (!fresh || !fresh.active || fresh.stock <= 0) return null;
          return {
            product: fresh,
            quantity: Math.min(item.quantity, fresh.stock, 20),
          };
        })
        .filter((item): item is CartItem => item !== null),
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const totalAoa = useMemo(
    () => items.reduce((sum, item) => sum + item.product.priceAoa * item.quantity, 0),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        isDrawerOpen,
        drawerStep,
        totalItems,
        totalAoa,
        openDrawer,
        openDrawerToStep,
        setDrawerStep,
        closeDrawer,
        addItem,
        removeItem,
        updateQuantity,
        syncCatalogProducts,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart deve ser utilizado dentro de CartProvider.');
  }
  return ctx;
}
