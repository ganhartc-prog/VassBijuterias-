import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  Info,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LUXURY_EASE,
  drawerBackdrop,
  drawerSlide,
  tabPanelTransition,
} from '../animations/motionPresets';
import { ANGOLA_PROVINCES, BRAND_INFO, DELIVERY_ZONES } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { createCustomerOrder, type CheckoutOrderResult } from '../services/boutiqueService';
import type { DeliveryMethodConfig, PaymentMethod, StoreSettings } from '../types';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  buildWhatsAppProofUrl,
  formatKz,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from '../utils/formatters';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  storeSettings?: StoreSettings | null;
}

type DrawerStep = 'cart' | 'checkout' | 'confirmed';

export function CartDrawer({ storeSettings }: CartDrawerProps) {
  const {
    items,
    isDrawerOpen,
    drawerStep: contextDrawerStep,
    totalAoa: subtotalAoa,
    closeDrawer,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();
  const isOnline = useOnlineStatus();
  const { user, profile, isSigningIn, signInWithGoogle } = useAuth();
  const { pushToast } = useToast();

  const availableDeliveryZones = useMemo<DeliveryMethodConfig[]>(() => {
    const configured = storeSettings?.deliveryZones?.filter((z) => z.active !== false);
    if (configured && configured.length > 0) return configured;
    return DELIVERY_ZONES.map((z) => ({ ...z, active: true }));
  }, [storeSettings]);

  const availablePaymentMethods = useMemo(() => {
    const configured = storeSettings?.paymentMethods;
    if (configured && configured.length > 0) {
      return BRAND_INFO.paymentMethods.filter((m) => configured.includes(m.id));
    }
    return [...BRAND_INFO.paymentMethods];
  }, [storeSettings]);

  const [step, setStep] = useState<DrawerStep>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [province, setProvince] = useState('Huambo');
  const [municipality, setMunicipality] = useState('Caála');
  const [neighborhood, setNeighborhood] = useState('');
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>(
    availableDeliveryZones[0]?.id ?? DELIVERY_ZONES[0].id,
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    availablePaymentMethods[0]?.id ?? 'multicaixa_express',
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmedReceipt, setConfirmedReceipt] = useState<CheckoutOrderResult | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);

  useEffect(() => {
    if (!availableDeliveryZones.some((z) => z.id === deliveryZoneId)) {
      setDeliveryZoneId(availableDeliveryZones[0]?.id ?? DELIVERY_ZONES[0].id);
    }
  }, [availableDeliveryZones, deliveryZoneId]);

  useEffect(() => {
    if (!availablePaymentMethods.some((m) => m.id === paymentMethod)) {
      setPaymentMethod(availablePaymentMethods[0]?.id ?? 'multicaixa_express');
    }
  }, [availablePaymentMethods, paymentMethod]);

  useEffect(() => {
    if (profile) {
      setCustomerName((prev) => prev || profile.displayName || '');
      setCustomerPhone((prev) => prev || profile.phone || '');
      setNeighborhood((prev) => prev || profile.address || '');
      if (profile.city) {
        const parts = profile.city.split(',').map((s) => s.trim());
        if (parts[0]) setMunicipality((prev) => (prev === 'Caála' ? parts[0] : prev));
        if (parts[1] && ANGOLA_PROVINCES.includes(parts[1])) {
          setProvince((prev) => (prev === 'Huambo' ? parts[1] : prev));
        }
      }
    } else if (user?.displayName) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!isDrawerOpen) {
      setConfirmedReceipt(null);
      setCopiedMessage(false);
      setStep('cart');
      return;
    }
    if (contextDrawerStep === 'checkout' && items.length > 0 && step === 'cart') {
      setStep('checkout');
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen, closeDrawer, contextDrawerStep, items.length, step]);

  const selectedZone =
    availableDeliveryZones.find((z) => z.id === deliveryZoneId) ?? availableDeliveryZones[0];
  const deliveryFeeAoa = items.length > 0 ? selectedZone?.feeAoa ?? 0 : 0;
  const grandTotalAoa = subtotalAoa + deliveryFeeAoa;

  const ownerPaymentInstructions =
    storeSettings?.paymentInstructions?.trim() ||
    'Multicaixa Express após confirmação de disponibilidade pela proprietária via WhatsApp.';

  const officialWhatsAppDisplay = storeSettings?.whatsapp || BRAND_INFO.whatsappDisplay;

  const handleProceedToCheckout = () => {
    if (items.length === 0) return;
    setStep('checkout');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      pushToast({
        type: 'error',
        title: 'Sem ligação à internet',
        description: 'Restabeleça a ligação para validar o stock em tempo real e finalizar a encomenda.',
      });
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !municipality.trim() || !neighborhood.trim()) {
      pushToast({
        type: 'error',
        title: 'Dados de entrega incompletos',
        description: 'Preencha nome, telefone, município e bairro/localização.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const receipt = await createCustomerOrder({
        customerName,
        customerPhone,
        province,
        municipality,
        neighborhood,
        paymentMethod,
        deliveryZoneId: selectedZone.id,
        notes,
        items: [...items],
      });

      clearCart();
      setConfirmedReceipt(receipt);
      setStep('confirmed');
      pushToast({
        type: 'success',
        title: `Encomenda ${receipt.orderNumber} registada`,
        description: 'A encomenda aguarda confirmação. Envie os detalhes no WhatsApp.',
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Erro ao registar encomenda.';
      pushToast({
        type: 'error',
        title: 'Não foi possível concluir a encomenda',
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const whatsAppOrderMessage = useMemo(() => {
    if (!confirmedReceipt) return '';
    return buildWhatsAppOrderMessage({
      orderNumber: confirmedReceipt.orderNumber,
      items: confirmedReceipt.lines,
      subtotalAoa: confirmedReceipt.subtotalAoa,
      deliveryFeeAoa: confirmedReceipt.deliveryFeeAoa,
      deliveryOption: confirmedReceipt.deliveryOption,
      totalAoa: confirmedReceipt.totalAoa,
      customerName: confirmedReceipt.customerName,
      customerPhone: confirmedReceipt.customerPhone,
      locationLabel: confirmedReceipt.locationLabel,
      paymentMethod: confirmedReceipt.paymentMethod,
      notes: confirmedReceipt.notes,
    });
  }, [confirmedReceipt]);

  const whatsAppOrderUrl = useMemo(() => {
    if (!confirmedReceipt) return '';
    return buildWhatsAppOrderUrl({
      orderNumber: confirmedReceipt.orderNumber,
      items: confirmedReceipt.lines,
      subtotalAoa: confirmedReceipt.subtotalAoa,
      deliveryFeeAoa: confirmedReceipt.deliveryFeeAoa,
      deliveryOption: confirmedReceipt.deliveryOption,
      totalAoa: confirmedReceipt.totalAoa,
      customerName: confirmedReceipt.customerName,
      customerPhone: confirmedReceipt.customerPhone,
      locationLabel: confirmedReceipt.locationLabel,
      paymentMethod: confirmedReceipt.paymentMethod,
      notes: confirmedReceipt.notes,
      whatsappPhone: confirmedReceipt.whatsappPhone || storeSettings?.whatsapp,
    });
  }, [confirmedReceipt, storeSettings?.whatsapp]);

  const whatsAppProofUrl = useMemo(() => {
    if (!confirmedReceipt) return '';
    return buildWhatsAppProofUrl(
      confirmedReceipt.orderNumber,
      confirmedReceipt.whatsappPhone || storeSettings?.whatsapp,
    );
  }, [confirmedReceipt, storeSettings?.whatsapp]);

  const handleCopyMessage = async () => {
    if (!whatsAppOrderMessage) return;
    try {
      await navigator.clipboard.writeText(whatsAppOrderMessage);
      setCopiedMessage(true);
      pushToast({
        type: 'success',
        title: 'Mensagem copiada',
        description: 'Pode colar a mensagem diretamente no WhatsApp.',
      });
      setTimeout(() => setCopiedMessage(false), 3000);
    } catch {
      pushToast({
        type: 'info',
        title: 'Selecione o texto abaixo para copiar manualmente',
      });
    }
  };

  const activeContentKey =
    step === 'confirmed' && confirmedReceipt
      ? 'confirmed'
      : items.length === 0
        ? 'empty'
        : step;

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <motion.div
          key="cart-backdrop"
          variants={drawerBackdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-50 flex justify-end bg-[#11100F]/55 backdrop-blur-xs"
          onClick={closeDrawer}
        >
          <motion.aside
            variants={drawerSlide}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full bg-[#FAF5EF] border-l border-[#EBD5C1] flex flex-col shadow-2xl"
            aria-label="Carrinho e Checkout VASS-ACESSÓRIOS"
          >
            {/* Cabeçalho do Drawer */}
            <div className="px-6 py-4 border-b border-[#EBD5C1] bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {step === 'checkout' && (
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={() => setStep('cart')}
                    className="p-1.5 rounded-lg text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] transition-colors"
                    aria-label="Voltar ao carrinho"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </motion.button>
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-[#11100F] truncate">
                    {step === 'cart'
                      ? 'Carrinho de Compras'
                      : step === 'checkout'
                        ? 'Finalizar Encomenda'
                        : 'Encomenda Registada'}
                  </h2>
                  <p className="text-xs text-[#50382D] truncate">
                    Multicaixa Express · Dinheiro Físico · Kz (AOA)
                  </p>
                </div>
              </div>
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={closeDrawer}
                className="p-2 rounded-lg text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] transition-colors shrink-0"
                aria-label="Fechar carrinho"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            {/* Corpo Rolável com transição entre passos */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeContentKey}
                  variants={tabPanelTransition}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="space-y-5"
                >
                  {step === 'confirmed' && confirmedReceipt ? (
                    <div className="space-y-4">
                      <div className="bg-white border border-[#C49343] rounded-2xl p-5 sm:p-6 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <motion.div
                              initial={{ scale: 0.8, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ duration: 0.28, ease: LUXURY_EASE }}
                              className="w-11 h-11 rounded-full bg-[#FAF5EF] border border-[#C49343]/40 flex items-center justify-center text-[#C49343] shrink-0"
                            >
                              <CheckCircle2 className="w-5 h-5" />
                            </motion.div>
                            <div>
                              <p className="text-[11px] uppercase tracking-[0.18em] text-[#C49343] font-semibold">
                                {formatOrderStatusLabel(confirmedReceipt.status)}
                              </p>
                              <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#11100F] tabular-nums">
                                {confirmedReceipt.orderNumber}
                              </h3>
                            </div>
                          </div>
                          <span className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
                            {formatKz(confirmedReceipt.totalAoa)}
                          </span>
                        </div>

                        <div className="border-t border-b border-[#EBD5C1] py-3 space-y-1.5 text-xs text-[#50382D]">
                          {confirmedReceipt.lines.map((line) => (
                            <div
                              key={line.productId}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                {line.quantity}x {line.name}
                              </span>
                              <span className="tabular-nums font-medium text-[#11100F] shrink-0">
                                {formatKz(line.lineTotalAoa)}
                              </span>
                            </div>
                          ))}
                          <div className="flex items-center justify-between pt-1.5 border-t border-[#EBD5C1]/60">
                            <span>Subtotal</span>
                            <span className="tabular-nums">{formatKz(confirmedReceipt.subtotalAoa)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Entrega ({confirmedReceipt.deliveryOption})</span>
                            <span className="tabular-nums">
                              {confirmedReceipt.deliveryFeeAoa > 0
                                ? formatKz(confirmedReceipt.deliveryFeeAoa)
                                : '0 Kz'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-semibold text-[#11100F]">
                            <span>Pagamento</span>
                            <span>{formatPaymentMethodLabel(confirmedReceipt.paymentMethod)}</span>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <span>Localização</span>
                            <span className="text-right text-[#11100F]">
                              {confirmedReceipt.locationLabel}
                            </span>
                          </div>
                        </div>

                        {confirmedReceipt.paymentMethod === 'multicaixa_express' ? (
                          <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1.5 text-xs text-[#50382D]">
                            <p className="font-semibold text-[#11100F]">
                              Instruções Multicaixa Express
                            </p>
                            <p className="leading-relaxed">
                              {confirmedReceipt.paymentInstructions || ownerPaymentInstructions}
                            </p>
                            <p className="text-[11px] text-[#50382D]">
                              Após confirmar a disponibilidade pelo WhatsApp, envie o comprovativo
                              na conversa. A proprietária confirma o pagamento manualmente no painel
                              — o envio da imagem não aprova automaticamente.
                            </p>
                          </div>
                        ) : (
                          <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] text-xs text-[#50382D] leading-relaxed">
                            <strong className="text-[#11100F]">Dinheiro físico:</strong> o pagamento
                            será efetuado presencialmente no levantamento ou no ato da entrega (
                            {confirmedReceipt.deliveryOption}).
                          </div>
                        )}
                      </div>

                      {/* Aviso Transparente sobre o WhatsApp sem API */}
                      <div className="bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-3">
                        <div className="flex items-start gap-2.5 text-xs text-[#50382D]">
                          <Info className="w-4 h-4 text-[#C49343] shrink-0 mt-0.5" />
                          <p className="leading-relaxed">
                            <strong className="text-[#11100F]">
                              Abrir o WhatsApp não envia a mensagem automaticamente:
                            </strong>{' '}
                            ao clicar abaixo, a conversa oficial com a VASS-ACESSÓRIOS (
                            {officialWhatsAppDisplay}) será aberta com o resumo já preenchido.
                            Confirme tocando em <strong>Enviar</strong> no seu WhatsApp.
                          </p>
                        </div>

                        <div className="space-y-2">
                          <a
                            href={whatsAppOrderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-3 px-4 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors inline-flex items-center justify-center gap-2"
                          >
                            <MessageCircle className="w-4 h-4 text-[#E5BD70]" />
                            <span>Abrir WhatsApp e Enviar Encomenda</span>
                          </a>

                          {confirmedReceipt.paymentMethod === 'multicaixa_express' && (
                            <a
                              href={whatsAppProofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2.5 px-4 rounded-lg border border-[#C49343] bg-[#FAF5EF] text-[#11100F] text-xs font-semibold hover:bg-[#EBD5C1]/35 transition-colors inline-flex items-center justify-center gap-2"
                            >
                              <Smartphone className="w-4 h-4 text-[#C49343]" />
                              <span>Enviar Comprovativo Multicaixa Express</span>
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleCopyMessage()}
                            className="w-full py-2.5 px-4 rounded-lg border border-[#EBD5C1] bg-white text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] transition-colors inline-flex items-center justify-center gap-2"
                          >
                            {copiedMessage ? (
                              <>
                                <Check className="w-4 h-4 text-[#16A34A]" />
                                <span>Mensagem Copiada</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4 text-[#C49343]" />
                                <span>Copiar Mensagem (se não tiver WhatsApp instalado)</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="pt-1">
                          <p className="text-[11px] font-medium text-[#50382D] mb-1">
                            Pré-visualização da mensagem preparada:
                          </p>
                          <pre className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] text-[11px] text-[#11100F] whitespace-pre-wrap font-sans leading-relaxed max-h-44 overflow-y-auto">
                            {whatsAppOrderMessage}
                          </pre>
                        </div>

                        <button
                          type="button"
                          onClick={closeDrawer}
                          className="w-full py-2.5 text-xs font-medium text-[#50382D] hover:text-[#11100F]"
                        >
                          Continuar na Boutique
                        </button>
                      </div>
                    </div>
                  ) : items.length === 0 ? (
                    <div className="py-16 text-center space-y-4">
                      <div className="w-14 h-14 rounded-full bg-white border border-[#EBD5C1] flex items-center justify-center mx-auto text-[#C49343]">
                        <ShoppingBag className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#11100F]">
                          O seu carrinho está vazio
                        </h3>
                        <p className="text-sm text-[#50382D] mt-1">
                          Explore os brincos, colares, pulseiras e conjuntos disponíveis na loja.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={closeDrawer}
                        className="px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-sm font-medium hover:bg-[#50382D] transition-colors"
                      >
                        Ver Coleção
                      </button>
                    </div>
                  ) : step === 'cart' ? (
                    <ul className="space-y-3">
                      <AnimatePresence initial={false}>
                        {items.map(({ product, quantity }) => {
                          const atStockMax = quantity >= Math.min(20, product.stock);
                          return (
                            <motion.li
                              layout
                              key={product.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: 18 }}
                              transition={{ duration: 0.22, ease: LUXURY_EASE }}
                              className="flex gap-3.5 bg-white border border-[#EBD5C1] rounded-xl p-3"
                            >
                              <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-[#FAF5EF]">
                                <SafeImage
                                  src={product.imageUrl}
                                  alt={product.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 min-w-0 flex flex-col justify-between">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#11100F] truncate">
                                      {product.name}
                                    </p>
                                    <p className="text-xs text-[#50382D] tabular-nums mt-0.5">
                                      {formatKz(product.priceAoa)} · Stock: {product.stock}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeItem(product.id)}
                                    className="p-1 text-[#50382D] hover:text-[#991B1B] transition-colors"
                                    aria-label={`Remover ${product.name}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>

                                <div className="flex items-center justify-between mt-2">
                                  <div className="inline-flex items-center border border-[#EBD5C1] rounded-md bg-[#FAF5EF]">
                                    <motion.button
                                      whileTap={{ scale: 0.88 }}
                                      type="button"
                                      onClick={() => updateQuantity(product.id, quantity - 1)}
                                      className="p-1.5 text-[#11100F] hover:text-[#C49343] transition-colors"
                                      aria-label="Diminuir"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </motion.button>
                                    <motion.span
                                      key={quantity}
                                      initial={{ scale: 0.78, opacity: 0.55 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      transition={{ duration: 0.16, ease: LUXURY_EASE }}
                                      className="px-2.5 text-xs font-semibold tabular-nums inline-block min-w-[24px] text-center"
                                    >
                                      {quantity}
                                    </motion.span>
                                    <motion.button
                                      whileTap={{ scale: 0.88 }}
                                      type="button"
                                      disabled={atStockMax}
                                      onClick={() => updateQuantity(product.id, quantity + 1)}
                                      className="p-1.5 text-[#11100F] hover:text-[#C49343] transition-colors disabled:opacity-35"
                                      aria-label="Aumentar"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </motion.button>
                                  </div>
                                  <span className="text-sm font-semibold text-[#11100F] tabular-nums">
                                    {formatKz(product.priceAoa * quantity)}
                                  </span>
                                </div>
                              </div>
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </ul>
                  ) : (
                    <form id="vass-checkout-form" onSubmit={handleCheckout} className="space-y-4">
                      {/* Resumo rápido das peças no checkout */}
                      <div className="bg-white border border-[#EBD5C1] rounded-xl p-3.5 flex items-center justify-between gap-3">
                        <div className="text-xs text-[#50382D]">
                          <span className="font-semibold text-[#11100F] tabular-nums">
                            {items.reduce((s, i) => s + i.quantity, 0)} peça(s)
                          </span>{' '}
                          no pedido · Subtotal{' '}
                          <strong className="text-[#11100F] tabular-nums">
                            {formatKz(subtotalAoa)}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStep('cart')}
                          className="text-xs font-semibold text-[#C49343] hover:underline shrink-0"
                        >
                          Alterar peças
                        </button>
                      </div>

                      {!isOnline && (
                        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2.5">
                          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                          <p className="leading-relaxed">
                            Encontra-se atualmente sem ligação à internet. Não é possível validar
                            preços ou confirmar encomendas offline.
                          </p>
                        </div>
                      )}

                      {!user && (
                        <div className="p-3.5 rounded-xl bg-white border border-[#C49343]/50 text-xs text-[#50382D] space-y-2">
                          <p>
                            Para gerar o código oficial da encomenda e validar o stock em segurança,
                            entre com a sua conta Google.
                          </p>
                          <button
                            type="button"
                            disabled={isSigningIn}
                            onClick={() => void signInWithGoogle()}
                            className="w-full py-2 px-3 rounded-lg bg-[#11100F] text-white text-xs font-medium hover:bg-[#50382D] transition-colors disabled:opacity-60"
                          >
                            {isSigningIn ? 'A autenticar...' : 'Entrar com Google'}
                          </button>
                        </div>
                      )}

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-[#50382D] mb-1">
                            Nome completo da cliente
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Ex.: Ana Maria Silva"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#50382D] mb-1">
                            Número de telefone / WhatsApp
                          </label>
                          <input
                            type="tel"
                            required
                            maxLength={30}
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="+244 9XX XXX XXX"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#50382D] mb-1">
                              Província
                            </label>
                            <select
                              value={province}
                              onChange={(e) => setProvince(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                            >
                              {ANGOLA_PROVINCES.map((prov) => (
                                <option key={prov} value={prov}>
                                  {prov}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#50382D] mb-1">
                              Município
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={60}
                              value={municipality}
                              onChange={(e) => setMunicipality(e.target.value)}
                              placeholder="Ex.: Caála"
                              className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#50382D] mb-1">
                            Bairro ou localização / ponto de referência
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={neighborhood}
                            onChange={(e) => setNeighborhood(e.target.value)}
                            placeholder="Ex.: Bairro Central, próximo ao mercado"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#50382D] mb-1">
                            Método de entrega
                          </label>
                          <select
                            value={deliveryZoneId}
                            onChange={(e) => setDeliveryZoneId(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                          >
                            {availableDeliveryZones.map((zone) => (
                              <option key={zone.id} value={zone.id}>
                                {zone.label}{' '}
                                {zone.feeAoa > 0 ? `(+${formatKz(zone.feeAoa)})` : '(0 Kz)'}
                              </option>
                            ))}
                          </select>
                          {selectedZone?.note && (
                            <p className="text-[11px] text-[#50382D] mt-1">{selectedZone.note}</p>
                          )}
                        </div>

                        <div>
                          <span className="block text-xs font-medium text-[#50382D] mb-1.5">
                            Método de pagamento
                          </span>
                          <div className="grid grid-cols-2 gap-2.5">
                            {availablePaymentMethods.map((method) => {
                              const selected = paymentMethod === method.id;
                              return (
                                <button
                                  key={method.id}
                                  type="button"
                                  onClick={() => setPaymentMethod(method.id)}
                                  className={`p-3 rounded-xl border text-left transition-colors ${
                                    selected
                                      ? 'border-[#C49343] bg-white text-[#11100F]'
                                      : 'border-[#EBD5C1] bg-[#FAF5EF] text-[#50382D] hover:bg-white'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 mb-1">
                                    {method.id === 'multicaixa_express' ? (
                                      <Smartphone className="w-3.5 h-3.5 text-[#C49343]" />
                                    ) : (
                                      <Banknote className="w-3.5 h-3.5 text-[#C49343]" />
                                    )}
                                    <span className="text-xs font-semibold">{method.label}</span>
                                  </div>
                                  <p className="text-[11px] text-[#50382D] leading-snug">
                                    {method.id === 'multicaixa_express'
                                      ? 'Comprovativo via WhatsApp · Validação manual'
                                      : 'Presencial no levantamento ou entrega'}
                                  </p>
                                </button>
                              );
                            })}
                          </div>

                          {paymentMethod === 'multicaixa_express' ? (
                            <div className="mt-2.5 p-3 rounded-xl bg-white border border-[#EBD5C1] text-xs text-[#50382D] space-y-1">
                              <p className="font-semibold text-[#11100F]">
                                Instruções da proprietária (Multicaixa Express)
                              </p>
                              <p className="leading-relaxed">{ownerPaymentInstructions}</p>
                              <p className="text-[11px] text-[#50382D]">
                                Estado inicial da encomenda: <strong>Aguardando confirmação</strong>.
                                A proprietária verifica o recebimento manualmente no painel após o
                                envio do comprovativo no WhatsApp.
                              </p>
                            </div>
                          ) : (
                            <div className="mt-2.5 p-3 rounded-xl bg-white border border-[#EBD5C1] text-xs text-[#50382D] leading-relaxed">
                              <strong className="text-[#11100F]">Dinheiro físico:</strong> pagamento
                              presencial combinado no levantamento ou no ato da entrega conforme a
                              modalidade selecionada.
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#50382D] mb-1">
                            Observações (opcional)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={300}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Ex.: embrulho para oferta, horário preferencial ou referência extra"
                            className="w-full px-3.5 py-2 rounded-lg bg-white border border-[#EBD5C1] text-sm text-[#11100F]"
                          />
                        </div>
                      </div>
                    </form>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Rodapé Fixo com Totais e Ação */}
            {items.length > 0 && step !== 'confirmed' && (
              <div className="p-5 sm:p-6 border-t border-[#EBD5C1] bg-white space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#50382D]">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium text-[#11100F]">
                    {formatKz(subtotalAoa)}
                  </span>
                </div>
                {step === 'checkout' && (
                  <div className="flex items-center justify-between text-xs text-[#50382D]">
                    <span>Entrega ({selectedZone?.label})</span>
                    <span className="tabular-nums font-medium text-[#11100F]">
                      {deliveryFeeAoa > 0 ? formatKz(deliveryFeeAoa) : '0 Kz'}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm pt-2 border-t border-[#EBD5C1]/60">
                  <span className="font-semibold text-[#11100F]">
                    {step === 'cart' ? 'Subtotal estimado' : 'Total a confirmar'}
                  </span>
                  <motion.span
                    key={step === 'cart' ? subtotalAoa : grandTotalAoa}
                    initial={{ opacity: 0.65, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: LUXURY_EASE }}
                    className="font-display text-xl font-semibold text-[#11100F] tabular-nums"
                  >
                    {formatKz(step === 'cart' ? subtotalAoa : grandTotalAoa)}
                  </motion.span>
                </div>

                {step === 'cart' ? (
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={handleProceedToCheckout}
                    className="w-full mt-1 py-3.5 px-5 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Continuar para Entrega & Pagamento</span>
                    <ArrowRight className="w-4 h-4 text-[#E5BD70]" />
                  </motion.button>
                ) : (
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    form="vass-checkout-form"
                    disabled={submitting || !isOnline}
                    className="w-full mt-1 py-3.5 px-5 rounded-lg bg-[#C49343] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60"
                  >
                    {!isOnline
                      ? 'Ligação necessária para finalizar'
                      : submitting
                        ? 'A validar preços e stock...'
                        : user
                          ? 'Finalizar Encomenda'
                          : 'Entrar com Google e Finalizar'}
                  </motion.button>
                )}
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
