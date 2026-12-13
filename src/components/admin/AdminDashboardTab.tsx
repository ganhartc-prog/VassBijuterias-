import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  LUXURY_EASE,
  fadeInUp,
  staggerGrid,
  staggerItem,
} from '../../animations/motionPresets';
import { BRAND_INFO, VISUAL_ASSETS } from '../../config/brand';
import type { Order, Product } from '../../types';
import { formatKz } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminDashboardTabProps {
  ownerName: string;
  orders: Order[];
  products: Product[];
  lowStockThreshold: number;
  onGoToTab: (tab: 'produtos' | 'encomendas' | 'stock') => void;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function isCancelledStatus(status: string): boolean {
  return status === 'cancelada' || status === 'cancelado';
}

function isPendingStatus(status: string): boolean {
  return (
    status === 'nova' ||
    status === 'aguardando_confirmacao' ||
    status === 'aguardando_pagamento' ||
    status === 'pendente'
  );
}

function isConfirmedPaymentStatus(status: string): boolean {
  return (
    status === 'pagamento_confirmado' ||
    status === 'em_preparacao' ||
    status === 'em_entrega' ||
    status === 'concluida' ||
    status === 'confirmado' ||
    status === 'entregue'
  );
}

export function AdminDashboardTab({
  ownerName,
  orders,
  products,
  lowStockThreshold,
  onGoToTab,
}: AdminDashboardTabProps) {
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(7);

  const kpis = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    let todaySalesAoa = 0;
    let monthSalesAoa = 0;
    let pendingOrders = 0;
    let confirmedPayments = 0;

    for (const order of orders) {
      if (isPendingStatus(order.status)) pendingOrders += 1;
      if (isConfirmedPaymentStatus(order.status)) confirmedPayments += 1;

      if (!isCancelledStatus(order.status)) {
        const dt = toDate(order.createdAt);
        if (dt) {
          if (dt >= startOfToday) todaySalesAoa += order.totalAoa || 0;
          if (dt >= startOfMonth) monthSalesAoa += order.totalAoa || 0;
        }
      }
    }

    const activeProducts = products.filter((p) => p.active).length;
    const outOfStockProducts = products.filter((p) => p.stock <= 0).length;
    const lowStockProducts = products.filter(
      (p) => p.stock > 0 && p.stock <= lowStockThreshold,
    ).length;

    return {
      todaySalesAoa,
      monthSalesAoa,
      totalOrders: orders.length,
      pendingOrders,
      confirmedPayments,
      activeProducts,
      outOfStockProducts,
      lowStockProducts,
    };
  }, [orders, products, lowStockThreshold]);

  // Evolução diária de vendas e encomendas nos últimos N dias
  const dailySeries = useMemo(() => {
    const days: Array<{ key: string; label: string; salesAoa: number; count: number }> = [];
    const now = new Date();
    for (let i = periodDays - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
      days.push({ key, label, salesAoa: 0, count: 0 });
    }

    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const order of orders) {
      const dt = toDate(order.createdAt);
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate(),
      ).padStart(2, '0')}`;
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.count += 1;
        if (!isCancelledStatus(order.status)) {
          bucket.salesAoa += order.totalAoa || 0;
        }
      }
    }
    return days;
  }, [orders, periodDays]);

  const maxSales = Math.max(1, ...dailySeries.map((d) => d.salesAoa));
  const maxOrderCount = Math.max(1, ...dailySeries.map((d) => d.count));

  const topProducts = useMemo(
    () =>
      products
        .filter((p) => (p.salesCount ?? 0) > 0)
        .sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0))
        .slice(0, 5),
    [products],
  );
  const maxProductSales = Math.max(1, ...topProducts.map((p) => p.salesCount ?? 0));

  const paymentDistribution = useMemo(() => {
    const validOrders = orders.filter((o) => !isCancelledStatus(o.status));
    const multicaixa = validOrders.filter((o) => o.paymentMethod === 'multicaixa_express');
    const cash = validOrders.filter((o) => o.paymentMethod === 'dinheiro_fisico');

    const multicaixaTotal = multicaixa.reduce((sum, o) => sum + (o.totalAoa || 0), 0);
    const cashTotal = cash.reduce((sum, o) => sum + (o.totalAoa || 0), 0);
    const totalCount = Math.max(1, validOrders.length);

    return {
      totalValid: validOrders.length,
      multicaixaCount: multicaixa.length,
      multicaixaTotal,
      multicaixaPct: Math.round((multicaixa.length / totalCount) * 100),
      cashCount: cash.length,
      cashTotal,
      cashPct: Math.round((cash.length / totalCount) * 100),
    };
  }, [orders]);

  return (
    <div className="space-y-8">
      {/* Banner Editorial da Proprietária */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
      >
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full overflow-hidden border border-[#C49343] shrink-0 bg-[#FAF5EF]">
              <SafeImage
                src={VISUAL_ASSETS.adminOwnerPortrait}
                alt={ownerName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold">
                Visão Geral em Tempo Real
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F]">
                Bem-vinda, {ownerName}
              </h2>
            </div>
          </div>

          <p className="text-sm text-[#50382D] max-w-xl leading-relaxed">
            Acompanhe vendas reais em Kz, encomendas pendentes e níveis de inventário da{' '}
            <strong className="text-[#11100F]">{BRAND_INFO.name}</strong> diretamente a partir do
            telemóvel ou computador.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onGoToTab('encomendas')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors"
            >
              <span>Ver Encomendas</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#E5BD70]" />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onGoToTab('produtos')}
              className="px-4 py-2 rounded-lg border border-[#EBD5C1] bg-[#FAF5EF] text-xs font-semibold text-[#11100F] hover:border-[#C49343] transition-colors"
            >
              Publicar Peça
            </motion.button>
            {kpis.lowStockProducts + kpis.outOfStockProducts > 0 && (
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => onGoToTab('stock')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D97706]/40 bg-[#FAF5EF] text-xs font-semibold text-[#991B1B]"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {kpis.outOfStockProducts + kpis.lowStockProducts} alerta(s) de stock
                </span>
              </motion.button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 aspect-16/9 lg:aspect-auto bg-[#11100F]">
          <SafeImage
            src={VISUAL_ASSETS.adminBanner}
            alt="Gestão editorial VASS-ACESSÓRIOS"
            className="w-full h-full object-cover"
          />
        </div>
      </motion.div>

      {/* 8 KPIs Reais do Firestore */}
      <motion.div
        variants={staggerGrid}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Vendas de hoje</span>
            <TrendingUp className="w-4 h-4 text-[#C49343]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] tabular-nums">
            {formatKz(kpis.todaySalesAoa)}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Vendas do mês</span>
            <TrendingUp className="w-4 h-4 text-[#C49343]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#C49343] tabular-nums">
            {formatKz(kpis.monthSalesAoa)}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Total de encomendas</span>
            <ShoppingBag className="w-4 h-4 text-[#11100F]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] tabular-nums">
            {kpis.totalOrders}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Encomendas pendentes</span>
            <Clock className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#D97706] tabular-nums">
            {kpis.pendingOrders}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Pagamentos confirmados</span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#16A34A] tabular-nums">
            {kpis.confirmedPayments}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Produtos ativos</span>
            <Package className="w-4 h-4 text-[#C49343]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F] tabular-nums">
            {kpis.activeProducts}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Produtos esgotados</span>
            <AlertTriangle className="w-4 h-4 text-[#991B1B]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#991B1B] tabular-nums">
            {kpis.outOfStockProducts}
          </p>
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="bg-white border border-[#EBD5C1] rounded-xl p-4 sm:p-5 space-y-1 transition-colors hover:border-[#C49343]/60"
        >
          <div className="flex items-center justify-between text-xs text-[#50382D]">
            <span>Stock reduzido (≤{lowStockThreshold})</span>
            <AlertTriangle className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#D97706] tabular-nums">
            {kpis.lowStockProducts}
          </p>
        </motion.div>
      </motion.div>

      {/* Filtro de Período para os Gráficos */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold text-[#11100F]">
          Indicadores & Gráficos Reais
        </h3>
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#EBD5C1] rounded-lg">
          {([7, 14, 30] as const).map((d) => {
            const active = periodDays === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodDays(d)}
                className={`relative px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'text-[#50382D] hover:text-[#11100F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dashboard-period-pill"
                    transition={{ duration: 0.2, ease: LUXURY_EASE }}
                    className="absolute inset-0 rounded-md bg-[#11100F]"
                  />
                )}
                <span className="relative z-10">{d} dias</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Gráficos Discretos & Elegantes com barras compositor-only (scaleY/scaleX) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Evolução das vendas */}
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-display text-lg font-semibold text-[#11100F]">
                Evolução das Vendas (Kz)
              </h4>
              <p className="text-xs text-[#50382D]">Últimos {periodDays} dias</p>
            </div>
            <span className="text-xs font-semibold text-[#C49343] tabular-nums">
              {formatKz(dailySeries.reduce((s, d) => s + d.salesAoa, 0))}
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#50382D]">
              Sem vendas registadas ainda neste período.
            </div>
          ) : (
            <div
              key={`sales-${periodDays}`}
              className="h-44 flex items-end gap-1.5 pt-4 border-b border-[#EBD5C1]"
            >
              {dailySeries.map((day, idx) => {
                const pct = Math.max(4, Math.round((day.salesAoa / maxSales) * 100));
                return (
                  <div
                    key={day.key}
                    className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0 h-full"
                    title={`${day.label}: ${formatKz(day.salesAoa)}`}
                  >
                    <div className="flex-1 w-full flex items-end">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{
                          duration: 0.38,
                          delay: Math.min(idx * 0.015, 0.25),
                          ease: LUXURY_EASE,
                        }}
                        className="w-full rounded-t-sm bg-[#C49343] origin-bottom"
                        style={{
                          height: `${day.salesAoa > 0 ? pct : 3}%`,
                          opacity: day.salesAoa > 0 ? 1 : 0.2,
                        }}
                      />
                    </div>
                    {periodDays <= 14 && (
                      <span className="text-[10px] text-[#50382D] truncate w-full text-center tabular-nums">
                        {day.label.slice(0, 5)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Gráfico 2: Encomendas por período */}
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-display text-lg font-semibold text-[#11100F]">
                Encomendas por Período
              </h4>
              <p className="text-xs text-[#50382D]">Volume diário de pedidos recebidos</p>
            </div>
            <span className="text-xs font-semibold text-[#11100F] tabular-nums">
              {dailySeries.reduce((s, d) => s + d.count, 0)} pedidos
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#50382D]">
              Sem encomendas registadas neste período.
            </div>
          ) : (
            <div
              key={`orders-${periodDays}`}
              className="h-44 flex items-end gap-1.5 pt-4 border-b border-[#EBD5C1]"
            >
              {dailySeries.map((day, idx) => {
                const pct = Math.max(4, Math.round((day.count / maxOrderCount) * 100));
                return (
                  <div
                    key={day.key}
                    className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0 h-full"
                    title={`${day.label}: ${day.count} encomenda(s)`}
                  >
                    <div className="flex-1 w-full flex items-end">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{
                          duration: 0.38,
                          delay: Math.min(idx * 0.015, 0.25),
                          ease: LUXURY_EASE,
                        }}
                        className="w-full rounded-t-sm bg-[#11100F] origin-bottom"
                        style={{
                          height: `${day.count > 0 ? pct : 3}%`,
                          opacity: day.count > 0 ? 1 : 0.15,
                        }}
                      />
                    </div>
                    {periodDays <= 14 && (
                      <span className="text-[10px] text-[#50382D] truncate w-full text-center tabular-nums">
                        {day.label.slice(0, 5)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Gráfico 3: Produtos mais vendidos */}
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div>
            <h4 className="font-display text-lg font-semibold text-[#11100F]">
              Produtos Mais Vendidos
            </h4>
            <p className="text-xs text-[#50382D]">
              Ranking real baseado em encomendas confirmadas
            </p>
          </div>

          {topProducts.length === 0 ? (
            <div className="flex items-center gap-4 py-4">
              <div className="w-20 h-16 rounded-xl overflow-hidden bg-[#FAF5EF] border border-[#EBD5C1] shrink-0">
                <SafeImage
                  src={VISUAL_ASSETS.adminEmptyBox}
                  alt="Sem vendas confirmadas"
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-xs text-[#50382D] leading-relaxed">
                Ainda não existem vendas confirmadas suficientes para gerar o ranking de peças
                mais vendidas.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {topProducts.map((prod, idx) => {
                const count = prod.salesCount ?? 0;
                const ratio = Math.max(0.08, count / maxProductSales);
                return (
                  <li key={prod.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#11100F] truncate">{prod.name}</span>
                      <span className="font-semibold text-[#50382D] tabular-nums shrink-0">
                        {count} un.
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#FAF5EF] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: ratio }}
                        transition={{
                          duration: 0.42,
                          delay: idx * 0.05,
                          ease: LUXURY_EASE,
                        }}
                        className="h-full w-full rounded-full bg-[#C49343] origin-left"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Gráfico 4: Distribuição dos pagamentos */}
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-display text-lg font-semibold text-[#11100F]">
                Distribuição dos Pagamentos
              </h4>
              <p className="text-xs text-[#50382D]">
                Multicaixa Express vs Dinheiro Físico
              </p>
            </div>
            <CreditCard className="w-4 h-4 text-[#C49343]" />
          </div>

          {paymentDistribution.totalValid === 0 ? (
            <div className="py-10 text-center text-xs text-[#50382D]">
              Sem encomendas ativas para calcular distribuição de pagamentos.
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <div className="h-3 rounded-full bg-[#FAF5EF] overflow-hidden flex">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.45, ease: LUXURY_EASE }}
                  className="bg-[#C49343] h-full origin-left"
                  style={{ width: `${paymentDistribution.multicaixaPct}%` }}
                />
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.45, delay: 0.08, ease: LUXURY_EASE }}
                  className="bg-[#11100F] h-full origin-left"
                  style={{ width: `${paymentDistribution.cashPct}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
                  <p className="text-xs font-semibold text-[#11100F]">Multicaixa Express</p>
                  <p className="font-display text-xl font-semibold text-[#C49343] tabular-nums">
                    {formatKz(paymentDistribution.multicaixaTotal)}
                  </p>
                  <p className="text-[11px] text-[#50382D] tabular-nums">
                    {paymentDistribution.multicaixaCount} encomenda(s) ({paymentDistribution.multicaixaPct}%)
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
                  <p className="text-xs font-semibold text-[#11100F]">Dinheiro Físico</p>
                  <p className="font-display text-xl font-semibold text-[#11100F] tabular-nums">
                    {formatKz(paymentDistribution.cashTotal)}
                  </p>
                  <p className="text-[11px] text-[#50382D] tabular-nums">
                    {paymentDistribution.cashCount} encomenda(s) ({paymentDistribution.cashPct}%)
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
