import React, { useEffect, useState } from 'react';
import {
  DatabaseBackup,
  Download,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { BrandLogoSvg } from '../../assets/BrandLogos';
import { BRAND_INFO, DELIVERY_ZONES, VISUAL_ASSETS } from '../../config/brand';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { saveStoreSettings, saveUserProfile } from '../../services/boutiqueService';
import type {
  Category,
  DeliveryMethodConfig,
  Order,
  PaymentMethod,
  Product,
  StockMovement,
  StorageProvider,
  StoreSettings,
} from '../../types';
import { formatKz } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminSettingsAndProfileTabProps {
  storeSettings: StoreSettings | null;
  categories?: Category[];
  products?: Product[];
  orders?: Order[];
  movements?: StockMovement[];
  onSettingsSaved: (nextSettings: StoreSettings) => void;
}

export function AdminSettingsAndProfileTab({
  storeSettings,
  categories = [],
  products = [],
  orders = [],
  movements = [],
  onSettingsSaved,
}: AdminSettingsAndProfileTabProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  // Owner Profile State
  const [ownerName, setOwnerName] = useState(profile?.displayName || 'Amélia Ernesto');
  const [ownerPhone, setOwnerPhone] = useState(profile?.phone || BRAND_INFO.whatsappDisplay);
  const [ownerCity, setOwnerCity] = useState(profile?.city || 'Caála, Huambo');
  const [ownerAddress, setOwnerAddress] = useState(profile?.address || 'Caála, Huambo, Angola');
  const [savingProfile, setSavingProfile] = useState(false);

  // Store Settings State
  const [brandName, setBrandName] = useState(storeSettings?.brandName || BRAND_INFO.name);
  const [slogan, setSlogan] = useState(storeSettings?.slogan || BRAND_INFO.slogan);
  const [logoVariant, setLogoVariant] = useState<'horizontal' | 'vertical' | 'emblem'>(
    storeSettings?.logoVariant || 'horizontal',
  );
  const [whatsapp, setWhatsapp] = useState(storeSettings?.whatsapp || BRAND_INFO.whatsappDisplay);
  const [contactEmail, setContactEmail] = useState(
    storeSettings?.contactEmail || BRAND_INFO.email,
  );
  const [location, setLocation] = useState(storeSettings?.location || BRAND_INFO.location);
  const [businessHours, setBusinessHours] = useState(
    storeSettings?.businessHours || 'Segunda a Sábado · 08h30 às 18h00',
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(
    storeSettings?.paymentMethods?.length
      ? storeSettings.paymentMethods
      : ['multicaixa_express', 'dinheiro_fisico'],
  );
  const [paymentInstructions, setPaymentInstructions] = useState(
    storeSettings?.paymentInstructions ||
      'Multicaixa Express após confirmação pelo WhatsApp ou dinheiro físico no ato da entrega.',
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(storeSettings?.lowStockThreshold ?? 5),
  );
  const [storageProvider, setStorageProvider] = useState<StorageProvider>(
    storeSettings?.storageProvider || 'local_server',
  );
  const [deliveryZones, setDeliveryZones] = useState<DeliveryMethodConfig[]>(
    storeSettings?.deliveryZones?.length
      ? storeSettings.deliveryZones
      : DELIVERY_ZONES.map((z) => ({ ...z, active: true })),
  );
  const [newZoneLabel, setNewZoneLabel] = useState('');
  const [newZoneFee, setNewZoneFee] = useState('1000');
  const [newZoneNote, setNewZoneNote] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (profile) {
      setOwnerName(profile.displayName || 'Amélia Ernesto');
      setOwnerPhone(profile.phone || BRAND_INFO.whatsappDisplay);
      setOwnerCity(profile.city || 'Caála, Huambo');
      setOwnerAddress(profile.address || 'Caála, Huambo, Angola');
    }
  }, [profile]);

  useEffect(() => {
    if (storeSettings) {
      setBrandName(storeSettings.brandName || BRAND_INFO.name);
      setSlogan(storeSettings.slogan || BRAND_INFO.slogan);
      setLogoVariant(storeSettings.logoVariant || 'horizontal');
      setWhatsapp(storeSettings.whatsapp || BRAND_INFO.whatsappDisplay);
      setContactEmail(storeSettings.contactEmail || BRAND_INFO.email);
      setLocation(storeSettings.location || BRAND_INFO.location);
      setBusinessHours(
        storeSettings.businessHours || 'Segunda a Sábado · 08h30 às 18h00',
      );
      if (storeSettings.paymentMethods?.length) {
        setPaymentMethods(storeSettings.paymentMethods);
      }
      if (storeSettings.paymentInstructions) {
        setPaymentInstructions(storeSettings.paymentInstructions);
      }
      if (typeof storeSettings.lowStockThreshold === 'number') {
        setLowStockThreshold(String(storeSettings.lowStockThreshold));
      }
      if (storeSettings.storageProvider) {
        setStorageProvider(storeSettings.storageProvider);
      }
      if (storeSettings.deliveryZones?.length) {
        setDeliveryZones(storeSettings.deliveryZones);
      }
    }
  }, [storeSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await saveUserProfile({
        uid: user.uid,
        displayName: ownerName,
        email: user.email || '',
        phone: ownerPhone,
        city: ownerCity,
        address: ownerAddress,
      });
      await refreshProfile();
      pushToast({
        type: 'success',
        title: 'Perfil da proprietária atualizado',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao atualizar perfil.';
      pushToast({ type: 'error', title: 'Falha ao guardar perfil', description: msg });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePaymentMethod = (method: PaymentMethod) => {
    setPaymentMethods((prev) => {
      if (prev.includes(method)) {
        if (prev.length === 1) {
          pushToast({
            type: 'info',
            title: 'Mantenha pelo menos um método de pagamento ativo',
          });
          return prev;
        }
        return prev.filter((m) => m !== method);
      }
      return [...prev, method];
    });
  };

  const handleAddDeliveryZone = () => {
    if (!newZoneLabel.trim()) return;
    const id = `zona_${Date.now()}`;
    setDeliveryZones((prev) => [
      ...prev,
      {
        id,
        label: newZoneLabel.trim(),
        feeAoa: Math.max(0, Math.round(Number(newZoneFee) || 0)),
        note: newZoneNote.trim() || 'Entrega combinada via WhatsApp',
        active: true,
      },
    ]);
    setNewZoneLabel('');
    setNewZoneFee('1000');
    setNewZoneNote('');
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const nextPayload: Omit<StoreSettings, 'updatedAt'> = {
        brandName,
        slogan,
        location,
        whatsapp,
        contactEmail,
        currency: 'AOA',
        paymentMethods,
        storageProvider,
        logoVariant,
        businessHours,
        paymentInstructions,
        lowStockThreshold: Math.max(1, Math.min(100, Math.round(Number(lowStockThreshold) || 5))),
        deliveryZones,
      };
      await saveStoreSettings(nextPayload);
      onSettingsSaved(nextPayload);
      pushToast({
        type: 'success',
        title: 'Configurações da boutique guardadas no Firestore',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao guardar configurações.';
      pushToast({ type: 'error', title: 'Erro ao guardar', description: msg });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportJsonBackup = () => {
    const today = new Date().toISOString().slice(0, 10);
    const snapshot = {
      format: 'vass-acessorios-backup-v1',
      exportedAt: new Date().toISOString(),
      exportedBy: user?.email || 'administracao',
      summary: {
        categories: categories.length,
        products: products.length,
        orders: orders.length,
        stockMovements: movements.length,
      },
      storeSettings,
      categories,
      products,
      orders,
      stockMovements: movements,
    };

    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vass-acessorios-backup-${today}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    pushToast({
      type: 'success',
      title: 'Backup JSON exportado',
      description: `Guardado com ${products.length} peças e ${orders.length} encomendas.`,
    });
  };

  return (
    <div className="space-y-8">
      {/* Perfil da Proprietária */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#C49343] shrink-0 bg-[#FAF5EF]">
              <SafeImage
                src={VISUAL_ASSETS.adminOwnerPortrait}
                alt="Proprietária VASS-ACESSÓRIOS"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] font-semibold text-[#C49343]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Administradora Verificada</span>
              </p>
              <h2 className="font-display text-xl font-semibold text-[#11100F] truncate">
                {ownerName}
              </h2>
              <p className="text-xs text-[#50382D] truncate">{user?.email}</p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-2 text-xs text-[#50382D]">
            <p>
              Os dados deste perfil assinam os registos auditáveis de encomendas, movimentações de
              stock e publicações da boutique.
            </p>
            <p className="text-[11px] text-[#50382D]">
              Para gerir sessões ou palavras-passe e administradores autorizados, utilize as abas{' '}
              <strong>Gestão de administradores</strong> e <strong>Segurança</strong> no menu
              Sistema.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#C49343]" />
            <h2 className="font-display text-xl font-semibold text-[#11100F]">
              Dados Pessoais da Proprietária
            </h2>
          </div>
          <p className="text-xs text-[#50382D]">
            Estes dados identificam a administradora responsável nos registos de stock e encomendas.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Telemóvel / WhatsApp
              </label>
              <input
                type="text"
                maxLength={30}
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Cidade / Município
              </label>
              <input
                type="text"
                maxLength={60}
                value={ownerCity}
                onChange={(e) => setOwnerCity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Endereço base
              </label>
              <input
                type="text"
                maxLength={200}
                value={ownerAddress}
                onChange={(e) => setOwnerAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-[#E5BD70]" />
            <span>{savingProfile ? 'A guardar...' : 'Guardar Perfil'}</span>
          </button>
        </form>
      </div>

      {/* Configurações Gerais da Loja */}
      <form
        onSubmit={handleSaveStoreSettings}
        className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EBD5C1] pb-4">
          <div className="flex items-center gap-2.5">
            <Settings2 className="w-5 h-5 text-[#C49343]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#11100F]">
                Configurações Oficiais da Boutique
              </h2>
              <p className="text-xs text-[#50382D]">
                Identidade comercial, horários, pagamentos, entregas e armazenamento.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60 shrink-0"
          >
            <Save className="w-4 h-4 text-[#E5BD70]" />
            <span>{savingSettings ? 'A guardar...' : 'Guardar Configurações'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Nome comercial
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">Slogan</label>
            <input
              type="text"
              required
              maxLength={100}
              value={slogan}
              onChange={(e) => setSlogan(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Variante de logótipo principal
            </label>
            <div className="flex items-center gap-3">
              <select
                value={logoVariant}
                onChange={(e) =>
                  setLogoVariant(e.target.value as 'horizontal' | 'vertical' | 'emblem')
                }
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              >
                <option value="horizontal">Horizontal Boutique</option>
                <option value="vertical">Vertical Editorial</option>
                <option value="emblem">Emblema VA</option>
              </select>
              <div className="p-2 rounded-lg bg-[#11100F] shrink-0">
                <BrandLogoSvg variant={logoVariant} className="h-6 w-auto" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Número WhatsApp
            </label>
            <input
              type="text"
              required
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Email comercial
            </label>
            <input
              type="email"
              required
              maxLength={160}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Localização
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Horários de atendimento
            </label>
            <input
              type="text"
              maxLength={140}
              value={businessHours}
              onChange={(e) => setBusinessHours(e.target.value)}
              placeholder="Ex.: Segunda a Sábado · 08h30 às 18h00"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Limite alerta de stock reduzido (un.)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Pagamentos e Armazenamento */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-[#EBD5C1]">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
              Dados & Métodos de Pagamento Aceites
            </p>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#EBD5C1] bg-[#FAF5EF] text-xs font-semibold text-[#11100F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={paymentMethods.includes('multicaixa_express')}
                  onChange={() => handleTogglePaymentMethod('multicaixa_express')}
                />
                <span>Multicaixa Express</span>
              </label>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#EBD5C1] bg-[#FAF5EF] text-xs font-semibold text-[#11100F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={paymentMethods.includes('dinheiro_fisico')}
                  onChange={() => handleTogglePaymentMethod('dinheiro_fisico')}
                />
                <span>Dinheiro Físico</span>
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Instruções de pagamento exibidas ao cliente
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
              Armazenamento de Fotografias
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStorageProvider('local_server')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  storageProvider === 'local_server'
                    ? 'border-[#C49343] bg-[#FAF5EF]'
                    : 'border-[#EBD5C1] bg-white'
                }`}
              >
                <p className="text-sm font-semibold text-[#11100F]">Servidor Boutique</p>
                <p className="text-xs text-[#50382D] mt-0.5">
                  Armazenamento direto e rápido em /uploads.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setStorageProvider('firebase_storage')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  storageProvider === 'firebase_storage'
                    ? 'border-[#C49343] bg-[#FAF5EF]'
                    : 'border-[#EBD5C1] bg-white'
                }`}
              >
                <p className="text-sm font-semibold text-[#11100F]">Firebase Cloud Storage</p>
                <p className="text-xs text-[#50382D] mt-0.5">
                  Bucket cloud configurado no projeto Firebase.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Métodos de Entrega */}
        <div className="space-y-3 pt-2 border-t border-[#EBD5C1]">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#C49343]" />
            <p className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
              Métodos & Taxas de Entrega
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {deliveryZones.map((zone, idx) => (
              <div
                key={zone.id}
                className="p-3.5 rounded-xl border border-[#EBD5C1] bg-[#FAF5EF]/60 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={zone.active}
                      onChange={(e) =>
                        setDeliveryZones((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, active: e.target.checked } : item,
                          ),
                        )
                      }
                      aria-label={`Ativar ${zone.label}`}
                    />
                    <p className="text-sm font-semibold text-[#11100F] truncate">{zone.label}</p>
                  </div>
                  <p className="text-xs text-[#50382D] truncate mt-0.5">{zone.note}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-semibold text-[#C49343] tabular-nums">
                    {zone.feeAoa === 0 ? 'Sem taxa' : formatKz(zone.feeAoa)}
                  </span>
                  {deliveryZones.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeliveryZones((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-[#50382D] hover:text-[#991B1B]"
                      aria-label={`Remover ${zone.label}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <input
              type="text"
              value={newZoneLabel}
              onChange={(e) => setNewZoneLabel(e.target.value)}
              placeholder="Nova zona (Ex.: Entrega Bela Vista)"
              className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            />
            <input
              type="number"
              min={0}
              value={newZoneFee}
              onChange={(e) => setNewZoneFee(e.target.value)}
              placeholder="Taxa Kz"
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs tabular-nums"
            />
            <input
              type="text"
              value={newZoneNote}
              onChange={(e) => setNewZoneNote(e.target.value)}
              placeholder="Nota informativa para a cliente"
              className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs"
            />
            <button
              type="button"
              onClick={handleAddDeliveryZone}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#C49343] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>
      </form>

      {/* Backup & Exportação Manual Sem Custos */}
      <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EBD5C1] pb-4">
          <div className="flex items-center gap-2.5">
            <DatabaseBackup className="w-5 h-5 text-[#C49343]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#11100F]">
                Cópia de Segurança &amp; Exportação Manual
              </h2>
              <p className="text-xs text-[#50382D]">
                Exportação direta em JSON sem custos adicionais de servidor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportJsonBackup}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] transition-colors shrink-0"
          >
            <Download className="w-4 h-4 text-[#E5BD70]" />
            <span>Exportar Backup Completo (JSON)</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1]">
            <p className="text-[11px] uppercase tracking-wider text-[#50382D]">Categorias</p>
            <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
              {categories.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1]">
            <p className="text-[11px] uppercase tracking-wider text-[#50382D]">Produtos</p>
            <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
              {products.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1]">
            <p className="text-[11px] uppercase tracking-wider text-[#50382D]">Encomendas</p>
            <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
              {orders.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1]">
            <p className="text-[11px] uppercase tracking-wider text-[#50382D]">Mov. Stock</p>
            <p className="font-display text-lg font-semibold text-[#11100F] tabular-nums">
              {movements.length}
            </p>
          </div>
        </div>

        <p className="text-xs text-[#50382D] leading-relaxed">
          O plano gratuito do Firebase (Spark) não inclui cópias de segurança automáticas
          agendadas no servidor. Recomenda-se transferir este ficheiro JSON semanalmente para o seu
          computador e guardar igualmente as imagens carregadas em <code>public/uploads</code>.
        </p>
      </section>
    </div>
  );
}
