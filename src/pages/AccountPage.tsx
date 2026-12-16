import React, { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, Save, User as UserIcon } from 'lucide-react';
import { BRAND_INFO } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchUserOrders, saveUserProfile } from '../services/boutiqueService';
import type { Order, StoreSettings } from '../types';
import {
  buildWhatsAppContactUrl,
  buildWhatsAppProofUrl,
  formatFirestoreTimestamp,
  formatKz,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from '../utils/formatters';

export function AccountPage({ storeSettings }: { storeSettings?: StoreSettings | null }) {
  const { user, profile, isSigningIn, signInWithGoogle, signOut, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Caála, Huambo');
  const [address, setAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setCity(profile.city || 'Caála, Huambo');
      setAddress(profile.address || '');
    } else if (user?.displayName) {
      setDisplayName(user.displayName);
    }
  }, [profile, user]);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoadingOrders(true);
    try {
      const list = await fetchUserOrders(user.uid);
      setOrders(list);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao carregar encomendas.';
      pushToast({ type: 'error', title: 'Erro na conta', description: msg });
    } finally {
      setLoadingOrders(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await saveUserProfile({
        uid: user.uid,
        displayName,
        email: user.email ?? '',
        phone,
        city,
        address,
      });
      await refreshProfile();
      pushToast({ type: 'success', title: 'Dados de entrega guardados' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao guardar perfil.';
      pushToast({ type: 'error', title: 'Falha ao guardar', description: msg });
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20">
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-[#FAF5EF] text-[#C49343] flex items-center justify-center mx-auto">
            <LogIn className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-[#11100F]">
              A Sua Conta na Boutique
            </h1>
            <p className="text-sm text-[#50382D]">
              Entre com a sua conta Google para acompanhar as suas encomendas e guardar os seus
              dados de entrega em Caála e Huambo.
            </p>
          </div>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void signInWithGoogle()}
            className="px-6 py-3 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60"
          >
            {isSigningIn ? 'A autenticar...' : 'Entrar com Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EBD5C1] pb-6">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-white border border-[#EBD5C1] flex items-center justify-center text-[#C49343]">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#11100F]">
              {profile?.displayName || user.displayName || 'Cliente VASS-ACESSÓRIOS'}
            </h1>
            <p className="text-xs text-[#50382D]">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#EBD5C1] bg-white text-xs font-medium text-[#50382D] hover:text-[#11100F] self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Terminar Sessão</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-[#11100F]">
            Dados de Entrega Preferenciais
          </h2>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Nome completo
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Telemóvel / WhatsApp (Angola)
            </label>
            <input
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+244 9XX XXX XXX"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Cidade / Município
            </label>
            <input
              type="text"
              maxLength={80}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Morada / Referência
            </label>
            <input
              type="text"
              maxLength={200}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Bairro, rua ou ponto de entrega"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-3 px-4 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{savingProfile ? 'A guardar...' : 'Guardar Dados'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#11100F]">
            Minhas Encomendas
          </h2>

          {loadingOrders ? (
            <p className="text-sm text-[#50382D]">A consultar o seu histórico...</p>
          ) : orders.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#11100F]">
                Ainda não realizou nenhuma encomenda.
              </p>
              <p className="text-xs text-[#50382D]">
                Quando concluir uma compra no saco, poderá acompanhar cada etapa aqui.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {orders.map((order) => {
                const awaitingPayment =
                  order.paymentMethod === 'multicaixa_express' &&
                  (order.status === 'aguardando_confirmacao' ||
                    order.status === 'aguardando_pagamento' ||
                    order.status === 'nova');
                return (
                  <li
                    key={order.id}
                    className="border border-[#EBD5C1] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF5EF]/50"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#50382D]">
                        <span className="font-semibold text-[#11100F] tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#C49343]">
                          {formatOrderStatusLabel(order.status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatPaymentMethodLabel(order.paymentMethod)}</span>
                      </div>
                      <p className="text-xs text-[#50382D]">
                        {order.deliveryAddress}, {order.city} ·{' '}
                        {formatFirestoreTimestamp(order.createdAt)}
                      </p>
                      {order.deliveryOption && (
                        <p className="text-[11px] text-[#50382D]">
                          Entrega: {order.deliveryOption}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <span className="font-display text-lg font-semibold text-[#11100F] tabular-nums mr-1">
                        {formatKz(order.totalAoa)}
                      </span>
                      {awaitingPayment && (
                        <a
                          href={buildWhatsAppProofUrl(
                            order.orderNumber,
                            storeSettings?.whatsapp,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-[#C49343] bg-white text-xs font-medium text-[#11100F] hover:bg-[#FAF5EF]"
                        >
                          Comprovativo
                        </a>
                      )}
                      <a
                        href={buildWhatsAppContactUrl(
                          `Olá ${BRAND_INFO.name}! Gostaria de acompanhar a encomenda ${order.orderNumber}.`,
                          storeSettings?.whatsapp,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-[#EBD5C1] bg-white text-xs font-medium text-[#11100F] hover:border-[#C49343]"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default AccountPage;
