import React from 'react';
import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LUXURY_EASE } from '../animations/motionPresets';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.22, ease: LUXURY_EASE }}
          role="status"
          aria-live="polite"
          className="bg-[#11100F] text-[#FAF5EF] border-b border-[#C49343]/40 px-4 py-2 text-xs"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center">
            <WifiOff className="w-3.5 h-3.5 text-[#E5BD70] shrink-0" />
            <span>
              Sem ligação à internet. A consulta em cache permanece visível, mas a finalização de
              encomendas requer ligação ativa.
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
