import React, { useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import { ORDER_STATUS_FLOW, VISUAL_ASSETS } from '../../config/brand';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchOrderHistoryAdmin,
  fetchOrderItemsAdmin,
  transitionOrderStatusBackend,
} from '../../services/boutiqueService';
import type { Order, OrderHistoryEntry, OrderItem, OrderStatus } from '../../types';
import {
  buildWhatsAppContactUrl,
  formatFirestoreTimestamp,
  formatKz,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminOrdersTabProps {
  orders: Order[];
  loading: boolean;
  onOrdersChanged: () => Promise<void>;
}

function getStatusTextClass(status: string): string {
  if (status === 'pagamento_confirmado' || status === 'concluida' || status === 'confirmado' || status === 'entregue') {
    return 'text-[#16A34A]';
  }
  if (status === 'cancelada' || status === 'cancelado') {
    return 'text-[#991B1B]';
  }
  if (status === 'aguardando_confirmacao' || status === 'aguardando_pagamento') {
    return 'text-[#D97706]';
  }
  if (status === 'nova' || status === 'pendente') {
    return 'text-[#C49343]';
  }
  return 'text-[#11100F]';
}

export function AdminOrdersTab({
  orders,
  loading,
  onOrdersChanged,
}: AdminOrdersTabProps) {
  const { pushToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryEntry[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('nova');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all') {
        const normalized =
          order.status === 'pendente'
            ? 'nova'
            : order.status === 'confirmado'
              ? 'pagamento_confirmado'
              : order.status === 'entregue'
                ? 'concluida'
                : order.status === 'cancelado'
                  ? 'cancelada'
                  : order.status;
        if (normalized !== statusFilter) return false;
      }
      if (q) {
        const hit =
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.city.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, searchQuery, statusFilter]);

  const openOrderDetail = async (order: Order) => {
    setSelectedOrder(order);
    const normalized =
      order.status === 'pendente'
        ? 'nova'
        : order.status === 'confirmado'
          ? 'pagamento_confirmado'
          : order.status === 'entregue'
            ? 'concluida'
            : order.status === 'cancelado'
              ? 'cancelada'
              : order.status;
    setNextStatus(normalized);
    setStatusNote('');
    setLoadingDetail(true);
    try {
      const [items, history] = await Promise.all([
        fetchOrderItemsAdmin(order.id),
        fetchOrderHistoryAdmin(order.id),
      ]);
      setOrderItems(items);
      setOrderHistory(history);
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao carregar detalhes',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleTransitionStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setUpdatingStatus(true);
    try {
      const res = await transitionOrderStatusBackend({
        orderId: selectedOrder.id,
        toStatus: nextStatus,
        note: statusNote.trim() || undefined,
      });
      await onOrdersChanged();
      const updatedHistory = await fetchOrderHistoryAdmin(selectedOrder.id);
      setOrderHistory(updatedHistory);
      setSelectedOrder((prev) =>
        prev
          ? { ...prev, status: res.toStatus, stockDeducted: res.stockDeducted }
          : null,
      );
      setStatusNote('');
      pushToast({
        type: 'success',
        title: `Encomenda ${selectedOrder.orderNumber} atualizada`,
        description: `Novo estado: ${formatOrderStatusLabel(res.toStatus)}`,
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Transição recusada',
        description: error instanceof Error ? error.message : 'Não foi possível atualizar.',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Gestão de Encomendas
          </h2>
          <p className="text-xs text-[#50382D]">
            Acompanhamento completo por estado com dedução e reposição transacional de stock.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#50382D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nº, cliente ou telefone..."
              className="pl-9 pr-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs w-full sm:w-56"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
          >
            <option value="all">Todos os 8 estados</option>
            {ORDER_STATUS_FLOW.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-[#50382D]">A carregar encomendas reais...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-36 aspect-4/3 rounded-xl overflow-hidden mx-auto border border-[#EBD5C1]">
              <SafeImage
                src={VISUAL_ASSETS.adminEmptyBox}
                alt="Sem encomendas"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-xl font-semibold text-[#11100F]">
                Nenhuma encomenda encontrada
              </h3>
              <p className="text-xs text-[#50382D]">
                Assim que uma cliente finalizar um pedido na loja, o registo real aparecerá aqui.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Tabela Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#EBD5C1] bg-[#FAF5EF] text-xs text-[#50382D]">
                    <th className="py-3.5 px-4 font-semibold">Encomenda</th>
                    <th className="py-3.5 px-4 font-semibold">Cliente & Local</th>
                    <th className="py-3.5 px-4 font-semibold">Pagamento</th>
                    <th className="py-3.5 px-4 font-semibold">Total</th>
                    <th className="py-3.5 px-4 font-semibold">Estado</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Detalhe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBD5C1]/60">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#FAF5EF]/50">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#11100F] tabular-nums">
                          {order.orderNumber}
                        </p>
                        <p className="text-xs text-[#50382D]">
                          {formatFirestoreTimestamp(order.createdAt)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#11100F]">{order.customerName}</p>
                        <p className="text-xs text-[#50382D]">
                          {order.customerPhone} · {order.city}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#50382D]">
                        {formatPaymentMethodLabel(order.paymentMethod)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#11100F] tabular-nums">
                        {formatKz(order.totalAoa)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-semibold ${getStatusTextClass(order.status)}`}
                        >
                          {formatOrderStatusLabel(order.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void openOrderDetail(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:border-[#C49343] hover:bg-[#FAF5EF]"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#C49343]" />
                          <span>Gerir</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cartões Mobile */}
            <div className="md:hidden divide-y divide-[#EBD5C1]">
              {filteredOrders.map((order) => (
                <div key={order.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[#11100F] tabular-nums">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-[#50382D]">
                        {order.customerName} · {order.city}
                      </p>
                    </div>
                    <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
                      {formatKz(order.totalAoa)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${getStatusTextClass(order.status)}`}
                    >
                      {formatOrderStatusLabel(order.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void openOrderDetail(order)}
                      className="px-3 py-1.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold"
                    >
                      Abrir Detalhe
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal de Detalhe da Encomenda + Histórico de Estados */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/60 backdrop-blur-xs"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#FAF5EF] border border-[#EBD5C1] rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 z-10 px-6 py-4 bg-white border-b border-[#EBD5C1] flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#C49343] font-semibold">
                  Detalhe da Encomenda
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#11100F] tabular-nums">
                  {selectedOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-lg text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF]"
                aria-label="Fechar detalhe da encomenda"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Dados da Cliente & Entrega */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white border border-[#EBD5C1] rounded-xl p-5 text-sm">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-[#50382D] font-semibold">
                    Cliente
                  </p>
                  <p className="font-semibold text-[#11100F]">{selectedOrder.customerName}</p>
                  <p className="text-xs text-[#50382D]">{selectedOrder.customerPhone}</p>
                  <p className="text-xs text-[#50382D]">{selectedOrder.customerEmail}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-[#50382D] font-semibold">
                    Entrega & Pagamento
                  </p>
                  <p className="text-xs text-[#11100F] font-medium">
                    {selectedOrder.deliveryOption || 'Entrega combinada'}
                  </p>
                  <p className="text-xs text-[#50382D]">
                    {selectedOrder.deliveryAddress}, {selectedOrder.city}
                  </p>
                  <p className="text-xs font-semibold text-[#C49343]">
                    {formatPaymentMethodLabel(selectedOrder.paymentMethod)}
                  </p>
                </div>
                {selectedOrder.notes && (
                  <div className="sm:col-span-2 pt-2 border-t border-[#EBD5C1]/60 text-xs text-[#50382D]">
                    <strong className="text-[#11100F]">Observações:</strong>{' '}
                    {selectedOrder.notes}
                  </div>
                )}
              </div>

              {/* Artigos da Encomenda */}
              <div className="bg-white border border-[#EBD5C1] rounded-xl p-5 space-y-3">
                <h4 className="font-display text-lg font-semibold text-[#11100F]">
                  Peças Encomendadas
                </h4>
                {loadingDetail ? (
                  <p className="text-xs text-[#50382D]">A carregar artigos...</p>
                ) : orderItems.length === 0 ? (
                  <p className="text-xs text-[#50382D]">Sem linhas detalhadas disponíveis.</p>
                ) : (
                  <ul className="divide-y divide-[#EBD5C1]/60">
                    {orderItems.map((item) => (
                      <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#FAF5EF] shrink-0">
                            <SafeImage
                              src={item.imageUrl}
                              alt={item.productName}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#11100F] truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-[#50382D] tabular-nums">
                              {item.quantity}x {formatKz(item.unitPriceAoa)}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[#11100F] tabular-nums shrink-0">
                          {formatKz(item.subtotalAoa)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="pt-3 border-t border-[#EBD5C1] space-y-1 text-xs text-[#50382D]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="tabular-nums">
                      {formatKz(selectedOrder.subtotalAoa ?? selectedOrder.totalAoa)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Taxa de entrega</span>
                    <span className="tabular-nums">
                      {formatKz(selectedOrder.deliveryFeeAoa ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-semibold text-[#11100F] pt-1">
                    <span>Total Final</span>
                    <span className="font-display tabular-nums">
                      {formatKz(selectedOrder.totalAoa)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Atualizar Estado (Transacional) */}
              <form
                onSubmit={handleTransitionStatus}
                className="bg-white border border-[#EBD5C1] rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display text-lg font-semibold text-[#11100F]">
                    Atualizar Estado da Encomenda
                  </h4>
                  <span className="text-xs text-[#50382D]">
                    {selectedOrder.stockDeducted
                      ? 'Stock já deduzido no inventário'
                      : 'Stock aguardando confirmação de pagamento'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#50382D] mb-1">
                      Novo estado
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                    >
                      {ORDER_STATUS_FLOW.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#50382D] mb-1">
                      Nota de registo (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Ex.: Pagamento Multicaixa Express validado"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={buildWhatsAppContactUrl(
                      `Olá ${selectedOrder.customerName}! Sobre a sua encomenda ${selectedOrder.orderNumber} (${formatOrderStatusLabel(nextStatus)}) na VASS-ACESSÓRIOS:`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#C49343] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF]"
                  >
                    <MessageCircle className="w-4 h-4 text-[#C49343]" />
                    <span>Contactar Cliente no WhatsApp</span>
                  </a>

                  <button
                    type="submit"
                    disabled={updatingStatus}
                    className="px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60"
                  >
                    {updatingStatus ? 'A atualizar...' : 'Guardar Novo Estado'}
                  </button>
                </div>
              </form>

              {/* Histórico Cronológico */}
              <div className="bg-white border border-[#EBD5C1] rounded-xl p-5 space-y-3">
                <h4 className="font-display text-lg font-semibold text-[#11100F] inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#C49343]" />
                  <span>Histórico de Alterações</span>
                </h4>
                {orderHistory.length === 0 ? (
                  <p className="text-xs text-[#50382D]">
                    Ainda sem alterações adicionais registadas para esta encomenda.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {orderHistory.map((entry) => (
                      <li
                        key={entry.id}
                        className="p-3 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1]/70 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#11100F]">
                            {entry.fromStatus
                              ? `${formatOrderStatusLabel(entry.fromStatus)} → ${formatOrderStatusLabel(entry.toStatus)}`
                              : `Estado inicial: ${formatOrderStatusLabel(entry.toStatus)}`}
                          </span>
                          <span className="text-[#50382D] tabular-nums">
                            {formatFirestoreTimestamp(entry.createdAt)}
                          </span>
                        </div>
                        <p className="text-[#50382D]">{entry.note}</p>
                        <p className="text-[11px] text-[#50382D]/80">
                          Registado por {entry.changedByEmail}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
