import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstall, triggerInstall } = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  if (!canInstall) return null;

  const handleInstall = async () => {
    setInstalling(true);
    try {
      await triggerInstall();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <button
      type="button"
      disabled={installing}
      onClick={() => void handleInstall()}
      className={
        compact
          ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#C49343]/50 bg-[#FAF5EF] text-[#11100F] text-xs font-medium hover:border-[#C49343] transition-colors disabled:opacity-60 whitespace-nowrap'
          : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#C49343] bg-[#FAF5EF] text-[#11100F] text-xs font-semibold hover:bg-[#EBD5C1]/30 transition-colors disabled:opacity-60 whitespace-nowrap'
      }
      aria-label="Instalar aplicação VASS-ACESSÓRIOS"
    >
      <Download className="w-3.5 h-3.5 text-[#C49343]" />
      <span>{installing ? 'A preparar...' : compact ? 'Instalar App' : 'Instalar Aplicação'}</span>
    </button>
  );
}
