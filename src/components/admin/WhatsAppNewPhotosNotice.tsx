import React from 'react';
import { MessageCircle } from 'lucide-react';
import { BRAND_INFO } from '../../config/brand';
import {
  WHATSAPP_NEW_PHOTOS_NOTICE,
  ZERO_COST_ASSETS_NOTE,
} from '../../config/vassStudioAssets';

interface WhatsAppNewPhotosNoticeProps {
  compact?: boolean;
  contextLabel?: string;
}

export function WhatsAppNewPhotosNotice({
  compact = false,
  contextLabel,
}: WhatsAppNewPhotosNoticeProps) {
  const message = contextLabel
    ? `Olá! Envio novas fotografias (${contextLabel}) para tratamento e publicação na loja VASS-ACESSÓRIOS.`
    : 'Olá! Envio novas fotografias para tratamento e publicação na loja VASS-ACESSÓRIOS.';
  const whatsappUrl = `https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(message)}`;

  if (compact) {
    return (
      <div className="rounded-lg border border-[#C49343]/45 bg-[#FAF5EF] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-[#50382D]">
          {WHATSAPP_NEW_PHOTOS_NOTICE}
        </p>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#11100F] hover:text-[#9A6B22] underline underline-offset-2 shrink-0"
        >
          <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>Enviar por WhatsApp</span>
        </a>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#C49343]/50 bg-[#FAF5EF] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-0.5">
        <p className="text-xs font-semibold text-[#11100F]">
          {WHATSAPP_NEW_PHOTOS_NOTICE}
        </p>
        <p className="text-[11px] text-[#50382D]">{ZERO_COST_ASSETS_NOTE}</p>
      </div>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-semibold hover:bg-[#50382D] transition-colors shrink-0"
      >
        <MessageCircle className="w-3.5 h-3.5 text-[#4ADE80]" />
        <span>WhatsApp</span>
      </a>
    </div>
  );
}
