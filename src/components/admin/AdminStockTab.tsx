import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { VISUAL_ASSETS } from '../../config/brand';
import { useToast } from '../../contexts/ToastContext';
import { recordStockMovementBackend } from '../../services/boutiqueService';
import type { Product, StockMovement, StockMovementType } from '../../types';
import { formatFirestoreTimestamp } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminStockTabProps {
  products: Product[];
  movements: StockMovement[];
  lowStockThreshold: number;
  preselectedProductId: string | null;
  onReloadAll: () => Promise<void>;
}

const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  entrada: 'Entrada de mercadoria',
  saida: 'Saída manual',
  ajuste: 'Ajuste direto',
  venda: 'Saída por venda',
  estorno: 'Reposição / Estorno',
};

export function AdminStockTab({
  products,
  movements,
  lowStockThreshold,
  preselectedProductId,
  onReloadAll,
}: AdminStockTabProps) {
  const { pushToast } = useToast();

  const [selectedProductId, setSelectedProductId] = useState(
    preselectedProductId || products[0]?.id || '',
  );
  const [movementType, setMovementType] = useState<'entrada' | 'saida' | 'ajuste'>('entrada');
  const [quantity, setQuantity] = useState('5');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedProductId) {
      setSelectedProductId(preselectedProductId);
    } else if (!selectedProductId && products[0]?.id) {
      setSelectedProductId(products[0].id);
    }
  }, [preselectedProductId, products, selectedProductId]);

  const alertProducts = useMemo(
    () =>
      products
        .filter((p) => p.stock <= lowStockThreshold)
        .sort((a, b) => a.stock - b.stock),
    [products, lowStockThreshold],
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      pushToast({ type: 'error', title: 'Selecione um produto primeiro' });
      return;
    }
    const qtyNum = Math.round(Number(quantity));
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      pushToast({ type: 'error', title: 'Quantidade inválida' });
      return;
    }
    if (!reason.trim()) {
      pushToast({
        type: 'error',
        title: 'Indique o motivo do movimento',
        description: 'Ex.: Reposição de fornecedor, contagem física ou peça danificada.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await recordStockMovementBackend({
        productId: selectedProductId,
        type: movementType,
        quantity: qtyNum,
        reason: reason.trim(),
      });
      await onReloadAll();
      setReason('');
      pushToast({
        type: 'success',
        title: 'Stock atualizado com controlo transacional',
        description: `Inventário atualizado: ${res.previousStock} → ${res.newStock} un.`,
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Operação recusada',
        description: error instanceof Error ? error.message : 'Erro ao movimentar stock.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Gestão de Stock & Inventário
          </h2>
          <p className="text-xs text-[#50382D]">
            Movimentações auditadas com bloqueio transacional no servidor contra stock negativo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onReloadAll()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] self-start"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#C49343]" />
          <span>Atualizar Inventário</span>
        </button>
      </div>

      {/* Alertas de Stock Reduzido e Esgotado */}
      <div className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 aspect-4/3 lg:aspect-auto bg-[#FAF5EF]">
          <SafeImage
            src={VISUAL_ASSETS.adminStockOrganizer}
            alt="Organização de stock VASS-ACESSÓRIOS"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-8 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-xl font-semibold text-[#11100F] inline-flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#D97706]" />
              <span>Alertas de Stock Reduzido & Esgotado</span>
            </h3>
            <span className="text-xs text-[#50382D] tabular-nums">
              Limite atual: ≤ {lowStockThreshold} un.
            </span>
          </div>

          {alertProducts.length === 0 ? (
            <p className="text-sm text-[#50382D]">
              Todos os produtos do catálogo encontram-se acima do limite mínimo de stock.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {alertProducts.slice(0, 6).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    setSelectedProductId(prod.id);
                    setMovementType('entrada');
                  }}
                  className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] hover:border-[#C49343] flex items-center justify-between gap-2 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#11100F] truncate">{prod.name}</p>
                    <p className="text-[11px] text-[#50382D] font-mono">
                      {prod.sku || prod.id.slice(0, 10).toUpperCase()}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums shrink-0 ${
                      prod.stock <= 0 ? 'text-[#991B1B]' : 'text-[#D97706]'
                    }`}
                  >
                    {prod.stock <= 0 ? 'Esgotado' : `${prod.stock} un.`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Formulário de Movimento Transacional */}
        <form
          onSubmit={handleSubmitMovement}
          className="lg:col-span-5 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
        >
          <h3 className="font-display text-xl font-semibold text-[#11100F]">
            Registar Movimento de Stock
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Produto</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            >
              {products.length === 0 ? (
                <option value="">Sem produtos publicados</option>
              ) : (
                products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} (Atual: {prod.stock} un.)
                  </option>
                ))
              )}
            </select>
            {selectedProduct && (
              <p className="text-xs text-[#50382D] mt-1 tabular-nums">
                Stock atual verificado: <strong>{selectedProduct.stock} unidade(s)</strong>
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'entrada', label: 'Entrada', icon: ArrowDownLeft },
                { id: 'saida', label: 'Saída', icon: ArrowUpRight },
                { id: 'ajuste', label: 'Ajuste', icon: Sliders },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = movementType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMovementType(opt.id)}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#11100F] border-[#11100F] text-white'
                      : 'bg-[#FAF5EF] border-[#EBD5C1] text-[#50382D] hover:text-[#11100F]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              {movementType === 'ajuste'
                ? 'Nova quantidade final em stock'
                : 'Quantidade a movimentar'}
            </label>
            <input
              type="number"
              min={movementType === 'ajuste' ? 0 : 1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Motivo / Documento de suporte
            </label>
            <textarea
              rows={2}
              required
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: Nova remessa recebida na Caála, conferência física..."
              className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || products.length === 0}
            className="w-full py-3 px-4 rounded-lg bg-[#C49343] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-50"
          >
            {submitting ? 'A processar transação...' : 'Confirmar Movimento de Stock'}
          </button>
        </form>

        {/* Histórico de Movimentações */}
        <div className="lg:col-span-7 bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EBD5C1] flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#11100F]">
              Histórico de Movimentações
            </h3>
            <span className="text-xs text-[#50382D] tabular-nums">
              {movements.length} registo(s)
            </span>
          </div>

          {movements.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#50382D]">
              Ainda não existem movimentações de stock registadas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF5EF] border-b border-[#EBD5C1] text-[#50382D]">
                    <th className="py-3 px-4 font-semibold">Peça</th>
                    <th className="py-3 px-4 font-semibold">Tipo</th>
                    <th className="py-3 px-4 font-semibold text-right">Saldo</th>
                    <th className="py-3 px-4 font-semibold">Motivo & Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBD5C1]/60">
                  {movements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-[#FAF5EF]/50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#11100F]">{mov.productName}</p>
                        <p className="font-mono text-[11px] text-[#50382D]">{mov.sku}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-[#11100F]">
                          {MOVEMENT_TYPE_LABELS[mov.type] ?? mov.type}
                        </span>
                        <p
                          className={`font-semibold tabular-nums ${
                            mov.delta >= 0 ? 'text-[#16A34A]' : 'text-[#991B1B]'
                          }`}
                        >
                          {mov.delta >= 0 ? `+${mov.delta}` : mov.delta} un.
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#50382D]">
                        {mov.previousStock} →{' '}
                        <strong className="text-[#11100F]">{mov.newStock}</strong>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#11100F]">{mov.reason}</p>
                        <p className="text-[11px] text-[#50382D] mt-0.5">
                          {mov.performedByEmail} · {formatFirestoreTimestamp(mov.createdAt)}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
