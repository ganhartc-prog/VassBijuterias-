import { BRAND_INFO } from '../config/brand';
import type { PaymentMethod, Product } from '../types';

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  nameMaxLength: 100,
  categoryNameMaxLength: 60,
  descriptionMaxLength: 600,
  materialMaxLength: 80,
  urlMaxLength: 500,
  phoneMaxLength: 30,
  addressMaxLength: 200,
  cityMaxLength: 80,
  notesMaxLength: 300,
  headlineMaxLength: 140,
  captionMaxLength: 600,
} as const;

export function formatKz(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${safe.toLocaleString('pt-PT')} Kz`;
}

export const PRICE_PENDING_LABEL = 'Preço sob confirmação';

export function isPricePending(
  product: Pick<Product, 'priceAoa' | 'ownerConfirmed'> | null | undefined,
): boolean {
  if (!product) return true;
  if (!Number.isFinite(product.priceAoa) || product.priceAoa <= 0) return true;
  return !product.ownerConfirmed;
}

export function formatProductPriceLabel(
  product: Pick<Product, 'priceAoa' | 'ownerConfirmed'>,
): string {
  return isPricePending(product) ? PRICE_PENDING_LABEL : formatKz(product.priceAoa);
}

export function isRealPromotion(
  product: Pick<Product, 'priceAoa' | 'compareAtPriceAoa' | 'isPromotion' | 'ownerConfirmed'>,
): boolean {
  if (isPricePending(product)) return false;
  return (
    (typeof product.compareAtPriceAoa === 'number' &&
      product.compareAtPriceAoa > product.priceAoa) ||
    Boolean(product.isPromotion && product.priceAoa > 0)
  );
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function slugifyId(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return normalized || `item-${Date.now()}`;
}

export function isSafeMediaUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.urlMaxLength) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  return method === 'multicaixa_express' ? 'Multicaixa Express' : 'Dinheiro Físico';
}

export function formatOrderStatusLabel(status: string): string {
  const map: Record<string, string> = {
    nova: 'Nova',
    aguardando_confirmacao: 'Aguardando confirmação',
    aguardando_pagamento: 'Aguardando pagamento',
    pagamento_confirmado: 'Pagamento confirmado',
    em_preparacao: 'Em preparação',
    em_entrega: 'Em entrega',
    concluida: 'Concluída',
    cancelada: 'Cancelada',
    pendente: 'Nova',
    confirmado: 'Pagamento confirmado',
    entregue: 'Concluída',
    cancelado: 'Cancelada',
  };
  return map[status] ?? status;
}

export function normalizeWhatsAppDigits(raw?: string): string {
  const digits = (raw ?? '').replace(/\D+/g, '');
  if (digits.length >= 9) {
    return digits.startsWith('244') ? digits : `244${digits}`;
  }
  return BRAND_INFO.whatsappDigits;
}

export interface WhatsAppOrderMessageInput {
  orderNumber: string;
  items: Array<{ name: string; sku?: string; quantity: number; lineTotalAoa: number }>;
  subtotalAoa: number;
  deliveryFeeAoa: number;
  deliveryOption?: string;
  totalAoa: number;
  customerName: string;
  customerPhone?: string;
  locationLabel: string;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export function buildWhatsAppOrderMessage(params: WhatsAppOrderMessageInput): string {
  const productLines = params.items.map(
    (item) =>
      `- ${item.quantity}x ${item.name}${item.sku ? ` (${item.sku})` : ''} — ${formatKz(item.lineTotalAoa)}`,
  );

  const deliveryValueText =
    params.deliveryFeeAoa > 0
      ? `${formatKz(params.deliveryFeeAoa)}${params.deliveryOption ? ` (${params.deliveryOption})` : ''}`
      : `0 Kz${params.deliveryOption ? ` (${params.deliveryOption})` : ''}`;

  const lines = [
    'Olá! Bem-vinda à VASS-ACESSÓRIOS.',
    '',
    'Gostaria de confirmar a seguinte encomenda:',
    '',
    `Número: ${params.orderNumber}`,
    '',
    'Produtos:',
    ...productLines,
    '',
    `Subtotal: ${formatKz(params.subtotalAoa)}`,
    '',
    `Entrega: ${deliveryValueText}`,
    '',
    `Total: ${formatKz(params.totalAoa)}`,
    '',
    `Cliente: ${params.customerName}${params.customerPhone ? ` (${params.customerPhone})` : ''}`,
    '',
    `Localização: ${params.locationLabel}`,
    '',
    `Pagamento: ${formatPaymentMethodLabel(params.paymentMethod)}`,
  ];

  if (params.notes?.trim()) {
    lines.push('', `Observações: ${params.notes.trim()}`);
  }

  lines.push(
    '',
    'Aguardo confirmação da disponibilidade.',
    '',
    'Obrigada pela preferência!',
  );

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(
  params: WhatsAppOrderMessageInput & { whatsappPhone?: string },
): string {
  const digits = normalizeWhatsAppDigits(params.whatsappPhone);
  const message = buildWhatsAppOrderMessage(params);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppContactUrl(message?: string, whatsappPhone?: string): string {
  const digits = normalizeWhatsAppDigits(whatsappPhone);
  const defaultMsg =
    message ?? 'Olá VASS-ACESSÓRIOS! Gostaria de saber mais sobre as peças disponíveis.';
  return `https://wa.me/${digits}?text=${encodeURIComponent(defaultMsg)}`;
}

export function buildWhatsAppProductInquiryUrl(params: {
  name: string;
  sku?: string;
  priceLabel: string;
  quantity?: number;
  whatsappPhone?: string;
}): string {
  const qty = Math.max(1, Math.round(params.quantity ?? 1));
  const codePart = params.sku ? ` (Ref: ${params.sku})` : '';
  const msg = [
    'Olá VASS-ACESSÓRIOS!',
    'Gostaria de consultar disponibilidade e confirmar a seguinte peça:',
    `- Peça: ${params.name}${codePart}`,
    `- Valor/Estado: ${params.priceLabel}`,
    `- Quantidade pretendida: ${qty}`,
    '',
    'Aguardo confirmação para entrega/levantamento em Caála ou Huambo.',
  ].join('\n');
  return buildWhatsAppContactUrl(msg, params.whatsappPhone);
}

export function buildWhatsAppProofUrl(orderNumber: string, whatsappPhone?: string): string {
  const digits = normalizeWhatsAppDigits(whatsappPhone);
  const msg = [
    'Olá! Bem-vinda à VASS-ACESSÓRIOS.',
    `Envio em anexo o comprovativo de pagamento Multicaixa Express referente à encomenda ${orderNumber} para verificação manual.`,
  ].join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return 'Agora mesmo';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const date = (ts as { toDate: () => Date }).toDate();
    return date.toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  if (ts instanceof Date) {
    return ts.toLocaleString('pt-PT');
  }
  return 'Registado';
}
