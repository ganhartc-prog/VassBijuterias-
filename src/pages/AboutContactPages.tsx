import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Copy,
  Gift,
  Mail,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { BRAND_INFO, VISUAL_ASSETS } from '../config/brand';
import { useToast } from '../contexts/ToastContext';
import type { AppRoute, StoreSettings } from '../types';
import { buildWhatsAppContactUrl } from '../utils/formatters';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs uppercase tracking-[0.22em] text-[#C49343] font-semibold">
            Sobre a Boutique · {BRAND_INFO.location}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#11100F] leading-tight">
            {BRAND_INFO.name}
          </h1>
          <p className="font-editorial italic text-2xl text-[#C49343]">
            {BRAND_INFO.slogan}
          </p>
          <p className="text-sm sm:text-base text-[#50382D] leading-relaxed">
            Nascida na Caála, província do Huambo, a VASS-ACESSÓRIOS dedica-se à venda de
            bijuterias e acessórios femininos escolhidos a pensar na elegância, confiança e brilho
            natural da mulher angolana.
          </p>
          <p className="text-sm sm:text-base text-[#50382D] leading-relaxed">
            Cada brinco, colar, anel, argola, pulseira ou conjunto passa por uma curadoria atenta
            ao acabamento dourado, ao conforto no uso diário e à apresentação cuidada em embalagem
            especial pronta para oferecer.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('produtos')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
            >
              <span>Ver Coleção</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={buildWhatsAppContactUrl('Olá VASS-ACESSÓRIOS! Gostaria de saber mais sobre a boutique.')}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-lg border border-[#EBD5C1] bg-white text-xs font-semibold text-[#11100F] hover:border-[#C49343] transition-colors inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4 text-[#C49343]" />
              <span>Atendimento WhatsApp</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden">
          <div className="aspect-4/3 bg-[#FAF5EF]">
            <SafeImage
              src={VISUAL_ASSETS.packagingChampagne}
              alt="Embalagem boutique VASS-ACESSÓRIOS"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-2.5">
          <Sparkles className="w-5 h-5 text-[#C49343]" />
          <h2 className="font-display text-xl font-semibold text-[#11100F]">
            Curadoria Feminina
          </h2>
          <p className="text-sm text-[#50382D] leading-relaxed">
            Peças versáteis para o dia a dia, trabalho, celebrações e ocasiões especiais, sempre
            com foco no detalhe dourado e no equilíbrio.
          </p>
        </div>

        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-2.5">
          <Gift className="w-5 h-5 text-[#C49343]" />
          <h2 className="font-display text-xl font-semibold text-[#11100F]">
            Embalagem Especial
          </h2>
          <p className="text-sm text-[#50382D] leading-relaxed">
            Preparamos cada pedido com cuidado estético em caixa champagne e fita acetinada, ideal
            para si ou para presentear alguém especial.
          </p>
        </div>

        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-2.5">
          <ShieldCheck className="w-5 h-5 text-[#C49343]" />
          <h2 className="font-display text-xl font-semibold text-[#11100F]">
            Compra Clara em Kz
          </h2>
          <p className="text-sm text-[#50382D] leading-relaxed">
            Preços transparentes em Kwanzas (AOA), pagamento por Multicaixa Express ou dinheiro
            físico e acompanhamento direto pelo WhatsApp.
          </p>
        </div>
      </section>
    </div>
  );
}

export function ContactPage({ storeSettings }: { storeSettings?: StoreSettings | null }) {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('Consulta sobre disponibilidade de peça');
  const [message, setMessage] = useState('');

  const whatsappDisplay = storeSettings?.whatsapp || BRAND_INFO.whatsappDisplay;
  const emailDisplay = storeSettings?.contactEmail || BRAND_INFO.email;
  const locationDisplay = storeSettings?.location || BRAND_INFO.location;
  const hoursDisplay = storeSettings?.businessHours || 'Segunda a Sábado · 08h30 às 18h00';

  const composedMessage = useMemo(() => {
    return [
      'Olá! Bem-vinda à VASS-ACESSÓRIOS.',
      name.trim() ? `O meu nome é ${name.trim()}.` : '',
      `Assunto: ${subject}.`,
      message.trim() || 'Gostaria de receber atendimento personalizado sobre a coleção.',
    ]
      .filter(Boolean)
      .join('\n');
  }, [name, subject, message]);

  const whatsAppHref = useMemo(
    () => buildWhatsAppContactUrl(composedMessage, storeSettings?.whatsapp),
    [composedMessage, storeSettings?.whatsapp],
  );

  const handleCopyContactMessage = async () => {
    try {
      await navigator.clipboard.writeText(composedMessage);
      pushToast({
        type: 'success',
        title: 'Mensagem copiada',
        description: `Pode enviar manualmente para ${whatsappDisplay}.`,
      });
    } catch {
      pushToast({
        type: 'info',
        title: 'Não foi possível copiar automaticamente',
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <header className="max-w-2xl space-y-2 border-b border-[#EBD5C1] pb-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#C49343] font-semibold">
          Atendimento Personalizado
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#11100F]">
          Contactos VASS-ACESSÓRIOS
        </h1>
        <p className="text-sm text-[#50382D]">
          Estamos na {locationDisplay}, prontas para esclarecer dúvidas, confirmar disponibilidade e
          combinar a sua entrega.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-lg bg-[#FAF5EF] text-[#C49343]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#11100F]">WhatsApp Oficial</h2>
                <p className="text-sm text-[#50382D] mt-0.5 tabular-nums">
                  {whatsappDisplay}
                </p>
                <a
                  href={buildWhatsAppContactUrl(undefined, storeSettings?.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-2 text-xs font-semibold text-[#C49343] hover:underline"
                >
                  Iniciar conversa no WhatsApp
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#EBD5C1]/60 pt-4">
              <div className="p-2.5 rounded-lg bg-[#FAF5EF] text-[#C49343]">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#11100F]">Email</h2>
                <a
                  href={`mailto:${emailDisplay}`}
                  className="text-sm text-[#50382D] hover:text-[#C49343] transition-colors mt-0.5 block"
                >
                  {emailDisplay}
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#EBD5C1]/60 pt-4">
              <div className="p-2.5 rounded-lg bg-[#FAF5EF] text-[#C49343]">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#11100F]">Localização</h2>
                <p className="text-sm text-[#50382D] mt-0.5">{locationDisplay}</p>
                <p className="text-xs text-[#50382D]/80 mt-1">
                  Pagamentos aceites: Multicaixa Express e dinheiro físico.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#EBD5C1]/60 pt-4">
              <div className="p-2.5 rounded-lg bg-[#FAF5EF] text-[#C49343]">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#11100F]">Horário de Atendimento</h2>
                <p className="text-sm text-[#50382D] mt-0.5">{hoursDisplay}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#EBD5C1] rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#11100F]">
              Enviar Mensagem Direta
            </h2>
            <p className="text-xs text-[#50382D] mt-1">
              Preencha os seus dados para abrir a conversa oficial no WhatsApp. Ao abrir a conversa,
              toque em Enviar no WhatsApp para concluir.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">O seu nome</label>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Carla Tchissola"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">Assunto</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              >
                <option value="Consulta sobre disponibilidade de peça">
                  Disponibilidade de peça
                </option>
                <option value="Atendimento personalizado para oferta">
                  Ajuda para escolher presente
                </option>
                <option value="Entrega na Caála / Huambo">Entrega na Caála / Huambo</option>
                <option value="Dúvida sobre encomenda">Acompanhamento de encomenda</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Mensagem</label>
            <textarea
              rows={4}
              maxLength={400}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Descreva as peças que procura ou a sua dúvida..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#C49343] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Abrir WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopyContactMessage()}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] transition-colors"
            >
              <Copy className="w-4 h-4 text-[#C49343]" />
              <span>Copiar Mensagem</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
