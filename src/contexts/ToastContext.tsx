import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toastTransition } from '../animations/motionPresets';
import type { ToastMessage } from '../types';

interface ToastContextValue {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const durationMs = toast.type === 'error' ? 12000 : 4500;
      window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ toasts, pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-[calc(100%-2rem)] pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const borderStyle =
              toast.type === 'error'
                ? 'border-[#991B1B]/40 bg-white text-[#11100F]'
                : toast.type === 'success'
                  ? 'border-[#C49343] bg-white text-[#11100F]'
                  : 'border-[#EBD5C1] bg-white text-[#11100F]';

            const labelColor =
              toast.type === 'error'
                ? 'text-[#991B1B]'
                : toast.type === 'success'
                  ? 'text-[#7A5114]'
                  : 'text-[#50382D]';

            return (
              <motion.div
                key={toast.id}
                layout
                variants={toastTransition}
                initial="hidden"
                animate="visible"
                exit="exit"
                role={toast.type === 'error' ? 'alert' : 'status'}
                className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 max-h-[50vh] overflow-y-auto ${borderStyle}`}
              >
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold uppercase tracking-wider ${labelColor}`}>
                    {toast.type === 'error'
                      ? 'Atenção'
                      : toast.type === 'success'
                        ? 'Confirmado'
                        : 'Informação'}
                  </p>
                  <p className="text-sm font-medium text-[#11100F] mt-0.5 break-words">
                    {toast.title}
                  </p>
                  {toast.description && (
                    <p className="text-xs text-[#50382D] mt-1 leading-relaxed break-words whitespace-pre-wrap">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-xs font-medium text-[#50382D] hover:text-[#11100F] shrink-0 px-1.5 py-0.5 transition-colors"
                  aria-label="Fechar notificação"
                >
                  Fechar
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast deve ser utilizado dentro de ToastProvider.');
  }
  return ctx;
}
