import React, { useMemo, useState } from 'react';
import {
  Eye,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { VISUAL_ASSETS } from '../../config/brand';
import type { CustomerSummary, Order, UserProfile } from '../../types';
import {
  formatFirestoreTimestamp,
  formatKz,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminCustomersTabProps {
  users: UserProfile[];
  orders: Order[];
}

export function AdminCustomersTab({ users, orders }: AdminCustomersTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);

  const customers = useMemo(() => {
    const map = new Map<string, CustomerSummary>();

    for (const u of users) {
      if (u.role === 'admin') continue;
      map.set(u.uid, {
        key: u.uid,
        uid: u.uid,
        name: u.displayName || 'Cliente VASS',
        email: u.email || '',
        phone: u.phone || 'Por indicar',
        city: u.city || 'Caála, Huambo',
        address: u.address || 'Por indicar',
        orderCount: 0,
        totalSpentAoa: 0,
        orders: [],
      });
    }

    for (const order of orders) {
      const key = order.userId || order.customerEmail || order.id;
      const existing = map.get(key) ?? {
        key,
        uid: order.userId,
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone,
        city: order.city,
        address: order.deliveryAddress,
        orderCount: 0,
        totalSpentAoa: 0,
        orders: [],
      };

      existing.name = order.customerName || existing.name;
      existing.phone = order.customerPhone || existing.phone;
      existing.city = order.city || existing.city;
      existing.address = order.deliveryAddress || existing.address;
      existing.orderCount += 1;
      if (order.status !== 'cancelada' && order.status !== 'cancelado') {
        existing.totalSpentAoa += order.totalAoa || 0;
      }
      if (!existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
      }
      existing.orders.push(order);
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.totalSpentAoa - a.totalSpentAoa);
  }, [users, orders]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q),
    );
  }, [customers, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Clientes da Boutique
          </h2>
          <p className="text-xs text-[#50382D]">
            Registo privado de clientes e histórico consolidado de compras em Kz.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#50382D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Nome, contacto ou cidade..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
          />
        </div>
      </div>

      <div className="bg-white border border-[#EBD5C1] rounded-xl p-4 flex items-start gap-3 text-xs text-[#50382D]">
        <ShieldCheck className="w-4 h-4 text-[#C49343] shrink-0 mt-0.5" />
        <p>
          Privacidade protegida: os dados pessoais de contacto e entrega estão acessíveis apenas à
          administração autenticada para atendimento e logística das encomendas.
        </p>
      </div>

      <div className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-36 aspect-4/3 rounded-xl overflow-hidden mx-auto border border-[#EBD5C1]">
              <SafeImage
                src={VISUAL_ASSETS.adminEmptyBox}
                alt="Sem clientes registados"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1">
              <p className="font-display text-xl font-semibold text-[#11100F]">
                Ainda não existem clientes registados
              </p>
              <p className="text-xs text-[#50382D]">
                Quando as clientes criarem conta ou realizarem encomendas, os seus resumos
                aparecerão aqui.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#FAF5EF] border-b border-[#EBD5C1] text-xs text-[#50382D]">
                    <th className="py-3.5 px-4 font-semibold">Cliente</th>
                    <th className="py-3.5 px-4 font-semibold">Contacto</th>
                    <th className="py-3.5 px-4 font-semibold">Localização</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Encomendas</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Total Compras</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Histórico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBD5C1]/60">
                  {filteredCustomers.map((customer) => (
                    <tr key={customer.key} className="hover:bg-[#FAF5EF]/50">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#11100F]">{customer.name}</p>
                        <p className="text-xs text-[#50382D]">{customer.email}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#11100F] tabular-nums">
                        {customer.phone}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#50382D]">{customer.city}</td>
                      <td className="py-3.5 px-4 text-right font-semibold text-[#11100F] tabular-nums">
                        {customer.orderCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-[#C49343] tabular-nums">
                        {formatKz(customer.totalSpentAoa)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(customer)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:border-[#C49343]"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#C49343]" />
                          <span>Ver</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#EBD5C1]">
              {filteredCustomers.map((customer) => (
                <div key={customer.key} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[#11100F]">{customer.name}</p>
                      <p className="text-xs text-[#50382D]">
                        {customer.phone} · {customer.city}
                      </p>
                    </div>
                    <p className="font-display text-base font-semibold text-[#C49343] tabular-nums">
                      {formatKz(customer.totalSpentAoa)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#50382D]">
                    <span className="tabular-nums">{customer.orderCount} encomenda(s)</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(customer)}
                      className="px-3 py-1 rounded-lg bg-[#11100F] text-white font-semibold"
                    >
                      Histórico
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal Histórico da Cliente */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/60 backdrop-blur-xs"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#FAF5EF] border border-[#EBD5C1] rounded-2xl shadow-2xl"
          >
            <div className="px-6 py-4 bg-white border-b border-[#EBD5C1] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#FAF5EF] border border-[#EBD5C1] flex items-center justify-center text-[#C49343]">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#11100F]">
                    {selectedCustomer.name}
                  </h3>
                  <p className="text-xs text-[#50382D]">{selectedCustomer.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-lg text-[#50382D] hover:text-[#11100F]"
                aria-label="Fechar ficha da cliente"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border border-[#EBD5C1] rounded-xl p-4 text-xs text-[#50382D]">
                <p className="inline-flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#C49343]" />
                  <span className="text-[#11100F] font-medium tabular-nums">
                    {selectedCustomer.phone}
                  </span>
                </p>
                <p className="inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#C49343]" />
                  <span className="text-[#11100F] font-medium">
                    {selectedCustomer.address}, {selectedCustomer.city}
                  </span>
                </p>
              </div>

              <div className="bg-white border border-[#EBD5C1] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-semibold text-[#11100F]">
                    Histórico de Encomendas
                  </h4>
                  <span className="text-xs font-semibold text-[#C49343] tabular-nums">
                    Total acumulado: {formatKz(selectedCustomer.totalSpentAoa)}
                  </span>
                </div>

                {selectedCustomer.orders.length === 0 ? (
                  <p className="text-xs text-[#50382D]">
                    Esta cliente ainda não finalizou encomendas.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {selectedCustomer.orders.map((order) => (
                      <li
                        key={order.id}
                        className="p-3 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1]/70 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#11100F] tabular-nums">
                            {order.orderNumber} · {formatOrderStatusLabel(order.status)}
                          </p>
                          <p className="text-[#50382D]">
                            {formatPaymentMethodLabel(order.paymentMethod)} ·{' '}
                            {formatFirestoreTimestamp(order.createdAt)}
                          </p>
                        </div>
                        <span className="font-display text-base font-semibold text-[#11100F] tabular-nums">
                          {formatKz(order.totalAoa)}
                        </span>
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
