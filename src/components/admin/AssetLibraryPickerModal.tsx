import React, { useState } from 'react';
import { Check, Images, X } from 'lucide-react';
import { VASS_STUDIO_PHOTO_ASSETS } from '../../config/vassStudioAssets';
import { SafeImage } from '../SafeImage';

export interface AssetPickerOption {
  url: string;
  label: string;
  code?: string;
  badge?: string;
}

interface AssetLibraryPickerModalProps {
  open: boolean;
  title?: string;
  selectedUrl?: string;
  extraOptions?: AssetPickerOption[];
  onSelect: (url: string, option: AssetPickerOption) => void;
  onClose: () => void;
}

export function AssetLibraryPickerModal({
  open,
  title = 'Selecionar da Biblioteca de Assets',
  selectedUrl,
  extraOptions = [],
  onSelect,
  onClose,
}: AssetLibraryPickerModalProps) {
  const [filter, setFilter] = useState<'studio' | 'editorial'>('studio');

  if (!open) return null;

  const studioOptions: AssetPickerOption[] = VASS_STUDIO_PHOTO_ASSETS.map((a) => ({
    url: a.url,
    label: a.title,
    code: a.code,
    badge: a.role === 'secondary_angle' ? '2º ângulo' : 'Principal',
  }));

  const items = filter === 'studio' ? studioOptions : extraOptions;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-white border border-[#EBD5C1] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl max-h-[88vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#FAF5EF] pb-3">
          <div className="flex items-center gap-2">
            <Images className="w-5 h-5 text-[#C49343] shrink-0" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#11100F]">{title}</h3>
              <p className="text-[11px] text-[#50382D]">
                Assets incluídos na app (Cloudflare gratuito · 0 Kz). Clique numa foto para aplicar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar biblioteca"
            className="p-1.5 rounded-lg text-[#50382D] hover:bg-[#FAF5EF] hover:text-[#11100F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {extraOptions.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFilter('studio')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                filter === 'studio'
                  ? 'bg-[#11100F] text-white'
                  : 'bg-[#FAF5EF] text-[#50382D] hover:text-[#11100F]'
              }`}
            >
              Fotos de Estúdio VASS ({studioOptions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('editorial')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                filter === 'editorial'
                  ? 'bg-[#11100F] text-white'
                  : 'bg-[#FAF5EF] text-[#50382D] hover:text-[#11100F]'
              }`}
            >
              Editoriais / Categorias ({extraOptions.length})
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 overflow-y-auto pr-1">
          {items.map((opt) => {
            const isSelected = selectedUrl === opt.url;
            return (
              <button
                key={`${opt.url}-${opt.code ?? opt.label}`}
                type="button"
                onClick={() => {
                  onSelect(opt.url, opt);
                  onClose();
                }}
                className={`group text-left rounded-xl border overflow-hidden transition-all ${
                  isSelected
                    ? 'border-[#C49343] ring-2 ring-[#C49343]/30 bg-[#FAF5EF]'
                    : 'border-[#EBD5C1] hover:border-[#C49343] bg-white'
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#FAF5EF] overflow-hidden">
                  <SafeImage
                    src={opt.url}
                    alt={opt.label}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                  {isSelected && (
                    <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#11100F] text-[#E5BD70] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                <div className="p-2 space-y-0.5">
                  {opt.code && (
                    <p className="text-[10px] font-mono font-semibold text-[#9A6B22]">
                      {opt.code}
                      {opt.badge ? ` · ${opt.badge}` : ''}
                    </p>
                  )}
                  <p className="text-[11px] font-medium text-[#11100F] line-clamp-2 leading-snug">
                    {opt.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
