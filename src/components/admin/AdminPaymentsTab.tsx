import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageCircle,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { transitionOrderStatusBackend } from '../../services/boutiqueService';
import type { Order, StoreSettings } from '../../types';
import {
  buildWhatsAppContactUrl,
  formatFirestoreTimestamp,
  formatKz,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from '../../utils/formatters';

interface AdminPaymentsTabProps {
  orders: Order[];
  storeSettings: StoreSettings | null;
  onOrdersChanged: () => Promise<void>;
  onGoToSettings: () => void;
}

function isPaymentPending(status: string): boolean {
  return (
    status === 'nova' ||
    status === 'pendente' ||
    status === 'aguardando_confirmacao' ||
    status === 'aguardando_pagamento'
  );
}

function isPaymentConfirmed(status: string): boolean {
  return (
    status === 'pagamento_confirmado' ||
    status === 'confirmado' ||
    status === 'em_preparacao' ||
    status === 'em_entrega' ||
    status === 'concluida' ||
    status === 'entregue'
  );
}

export function AdminPaymentsTab({
  orders,
  storeSettings,
  onOrdersChanged,
  onGoToSettings,
}: AdminPaymentsTabProps) {
  const { pushToast } = useToast();
  const [filterMethod, setFilterMethod] = useState<'all' | 'multicaixa_express' | 'dinheiro_fisico'>('all');
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);

  const summary = useMemo(() => {
    let confirmedTotalAoa = 0;
    let pendingMcxCount = 0;
    let pendingMcxAoa = 0;
    let pendingCashCount = 0;
    let pendingCashAoa = 0;

    for (const order of orders) {
      if (isPaymentConfirmed(order.status)) {
        confirmedTotalAoa += order.totalAoa || 0;
      } else if (isPaymentPending(order.status)) {
        if (order.paymentMethod === 'multicaixa_express') {
          pendingMcxCount += 1;
          pendingMcxAoa += order.totalAoa || 0;
        } else {
          pendingCashCount += 1;
          pendingCashAoa += order.totalAoa || 0;
        }
      }
    }

    return {
      confirmedTotalAoa,
      pendingMcxCount,
      pendingMcxAoa,
      pendingCashCount,
      pendingCashAoa,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (filterMethod !== 'all' && order.paymentMethod !== filterMethod) return false;
      return order.status !== 'cancelada' && order.status !== 'cancelado';
    });
  }, [orders, filterMethod]);

  const handleManualConfirmPayment = async (order: Order) => {
    setProcessingOrderId(order.id);
    try {
      await transitionOrderStatusBackend({
        orderId: order.id,
        toStatus: 'pagamento_confirmado',
        note:
          order.paymentMethod === 'multicaixa_express'
            ? 'Recebimento Multicaixa Express conferido manualmente na conta bancária.'
            : 'Pagamento em dinheiro físico confirmado presencialmente.',
      });
      await onOrdersChanged();
      pushToast({
        type: 'success',
        title: `Pagamento confirmado (${order.orderNumber})`,
        description: 'Stock atualizado atomicamente no servidor.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Não foi possível confirmar pagamento',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleRequestPaymentWhatsApp = async (order: Order) => {
    setProcessingOrderId(order.id);
    try {
      await transitionOrderStatusBackend({
        orderId: order.id,
        toStatus: 'aguardando_pagamento',
        note: 'Disponibilidade confirmada; aguarda envio do comprovativo Multicaixa Express ou preparação para pagamento físico.',
      });
      await onOrdersChanged();
      pushToast({
        type: 'info',
        title: `Encomenda ${order.orderNumber} marcada como Aguardando Pagamento`,
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha ao atualizar estado',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setProcessingOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-[#FFF8EB] border border-[#E5BD70] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#8B5A12] shrink-0 mt-0.5" />
          <div className="text-xs text-[#50382D] space-y-1">
            <p className="font-semibold text-[#11100F]">
              Regra de Verificação Manual Angolana (Multicaixa Express &amp; Dinheiro Físico)
            </p>
            <p>
              Nenhuma imagem ou comprovativo enviado pelo WhatsApp gera confirmação automática.
              Verifique sempre o saldo ou recebimento presencial antes de confirmar.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGoToSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#E5BD70] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#C49343]" />
          <span>Editar Instruções</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Recebimentos Confirmados</span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="font-display text-2xl font-semibold text-[#11100F] tabular-nums">
            {formatKz(summary.confirmedTotalAoa)}
          </p>
          <p className="text-[11px] text-[#50382D]">
            Encomendas com pagamento validado manualmente
          </p>
        </div>

        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Multicaixa Express Pendente</span>
            <CreditCard className="w-4 h-4 text-[#C49343]" />
          </div>
          <p className="font-display text-2xl font-semibold text-[#11100F] tabular-nums">
            {formatKz(summary.pendingMcxAoa)}
          </p>
          <p className="text-[11px] text-[#50382D] tabular-nums">
            {summary.pendingMcxCount} pedido(s) a aguardar verificação bancária
          </p>
        </div>

        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Dinheiro Físico Pendente</span>
            <Banknote className="w-4 h-4 text-[#50382D]" />
          </div>
          <p className="font-display text-2xl font-semibold text-[#11100F] tabular-nums">
            {formatKz(summary.pendingCashAoa)}
          </p>
          <p className="text-[11px] text-[#50382D] tabular-nums">
            {summary.pendingCashCount} pedido(s) para entrega ou levantamento
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#FAF5EF] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#11100F]">
              Conferência de Pagamentos
            </h2>
            <p className="text-xs text-[#50382D]">
              Instruções atuais: {storeSettings?.paymentInstructions || 'Multicaixa Express ou dinheiro físico.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'multicaixa_express', label: 'Multicaixa Express' },
                { id: 'dinheiro_fisico', label: 'Dinheiro Físico' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMethod(opt.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterMethod === opt.id
                    ? 'bg-[#11100F] text-white'
                    : 'bg-[#FAF5EF] text-[#50382D] hover:text-[#11100F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <p className="text-sm text-[#50382D] py-6 text-center">
            Nenhuma encomenda ativa para o filtro selecionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EBD5C1] text-[11px] uppercase tracking-wider text-[#50382D]">
                  <th className="py-2.5 pr-4">Encomenda</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3">Método</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 pl-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FAF5EF]">
                {filteredOrders.map((order) => {
                  const pending = isPaymentPending(order.status);
                  const confirmed = isPaymentConfirmed(order.status);
                  const busy = processingOrderId === order.id;

                  return (
                    <tr key={order.id} className="align-middle">
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <p className="font-semibold text-[#11100F] tabular-nums">
                          {order.orderNumber}
                        </p>
                        <p className="text-[11px] text-[#50382D]">
                          {formatFirestoreTimestamp(order.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#11100F]">{order.customerName}</p>
                        <p className="text-[11px] text-[#50382D] tabular-nums">
                          {order.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-medium text-[#11100F]">
                        {formatPaymentMethodLabel(order.paymentMethod)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            confirmed ? 'text-[#16A34A]' : 'text-[#D97706]'
                          }`}
                        >
                          {confirmed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{formatOrderStatusLabel(order.status)}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap font-semibold text-[#11100F] tabular-nums">
                        {formatKz(order.totalAoa)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={buildWhatsAppContactUrl(
                              `Olá ${order.customerName}, sobre o pagamento da encomenda ${order.orderNumber} (${formatKz(order.totalAoa)}) na VASS-ACESSÓRIOS:`,
                              order.customerPhone,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF]"
                            title="Contactar cliente via WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          {pending && (
                            <>
                              {order.status !== 'aguardando_pagamento' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRequestPaymentWhatsApp(order)}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#EBD5C1] text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
                                >
                                  Pedir Pagamento
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleManualConfirmPayment(order)}
                                className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-semibold hover:bg-[#15803D] disabled:opacity-50"
                              >
                                {busy ? 'A confirmar...' : 'Confirmar Pagamento'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
