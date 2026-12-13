import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  Rocket,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BrandLogoSvg, downloadSvgById, type LogoVariant } from '../../assets/BrandLogos';
import {
  BRAND_INFO,
  DEFAULT_HERO_SLIDES,
  DESIGN_TOKENS,
  EDITORIAL_CAMPAIGN_ASSETS,
  VISUAL_ASSETS,
} from '../../config/brand';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchBrandIdentityDraftAdmin,
  publishBrandIdentityToStoreAdmin,
  saveBrandIdentityDraftAdmin,
} from '../../services/boutiqueService';
import { uploadBoutiqueImage } from '../../services/storageService';
import type {
  BrandIdentityDraft,
  HeroSlideConfig,
  HeroSlideTargetType,
  StorageProvider,
  StoreSettings,
} from '../../types';
import { formatFirestoreTimestamp } from '../../utils/formatters';
import { SafeImage } from '../SafeImage';

interface AdminVisualIdentityTabProps {
  storeSettings: StoreSettings | null;
  storageProvider: StorageProvider;
  onSettingsSaved: (nextSettings: StoreSettings) => void;
  onReloadCatalog: () => Promise<void>;
}

interface LogoCardItem {
  variant: LogoVariant;
  title: string;
  subtitle: string;
  surfaceClass: string;
  filename: string;
}

const LOGO_VARIATIONS: LogoCardItem[] = [
  {
    variant: 'emblem',
    title: '01. Símbolo VA Isolado',
    subtitle: 'Monograma caligráfico VA com pulseira de cinco esferas douradas',
    surfaceClass: 'bg-[#11100F]',
    filename: 'vass-simbolo-va.svg',
  },
  {
    variant: 'horizontal',
    title: '02. Logótipo Horizontal',
    subtitle: 'Aplicação editorial para cabeçalhos, assinaturas e faturas',
    surfaceClass: 'bg-[#FAF5EF]',
    filename: 'vass-logo-horizontal.svg',
  },
  {
    variant: 'vertical',
    title: '03. Logótipo Vertical',
    subtitle: 'Composição principal com tipografia manuscrita e subtítulo',
    surfaceClass: 'bg-[#11100F]',
    filename: 'vass-logo-vertical.svg',
  },
  {
    variant: 'mono_black',
    title: '04. Versão Monocromática Preta',
    subtitle: 'Impressão a uma cor sobre papel champagne, etiquetas e recibos',
    surfaceClass: 'bg-white',
    filename: 'vass-logo-monocromatico-preto.svg',
  },
  {
    variant: 'gold_transparent',
    title: '05. Dourado Fundo Transparente',
    subtitle: 'Sobreposição sobre fotografias de campanha e redes sociais',
    surfaceClass: 'bg-[#50382D]',
    filename: 'vass-logo-dourado-transparente.svg',
  },
  {
    variant: 'app_icon',
    title: '06. Ícone Quadrado de Aplicação',
    subtitle: 'Avatar oficial WhatsApp, Instagram e atalho mobile',
    surfaceClass: 'bg-[#FAF5EF]',
    filename: 'vass-icone-aplicacao.svg',
  },
  {
    variant: 'sphere_pattern',
    title: '07. Padrão Decorativo de Esferas',
    subtitle: 'Malha contínua para papel de seda, sacos e forro de caixas',
    surfaceClass: 'bg-[#FAF5EF]',
    filename: 'vass-padrao-esferas-douradas.svg',
  },
  {
    variant: 'packaging_ornament',
    title: '08. Elementos Ornamentais Embalagem',
    subtitle: 'Moldura de cantoneira, selo central e assinatura Caála, Huambo',
    surfaceClass: 'bg-[#FAF5EF]',
    filename: 'vass-ornamento-embalagem.svg',
  },
];

export function AdminVisualIdentityTab({
  storeSettings,
  storageProvider,
  onSettingsSaved,
  onReloadCatalog,
}: AdminVisualIdentityTabProps) {
  const { pushToast } = useToast();

  const [draft, setDraft] = useState<Omit<BrandIdentityDraft, 'id' | 'updatedByEmail' | 'updatedAt'>>({
    logoVariant: storeSettings?.logoVariant || 'horizontal',
    slogan: storeSettings?.slogan || BRAND_INFO.slogan,
    primaryColor: storeSettings?.publishedPrimaryColor || '#11100F',
    accentColor: storeSettings?.publishedAccentColor || '#C49343',
    typographyDisplay: 'Playfair Display',
    typographyEditorial: 'Cormorant Garamond',
    heroBannerDesktopUrl: storeSettings?.publishedHeroDesktopUrl || VISUAL_ASSETS.heroDesktop,
    heroBannerMobileUrl: storeSettings?.publishedHeroMobileUrl || VISUAL_ASSETS.heroMobile,
    promoBannerUrl: storeSettings?.publishedPromoBannerUrl || VISUAL_ASSETS.bannerPromocoes,
    heroSlidesDraft:
      storeSettings?.publishedHeroSlides && storeSettings.publishedHeroSlides.length > 0
        ? storeSettings.publishedHeroSlides
        : DEFAULT_HERO_SLIDES,
  });
  const [draftRecord, setDraftRecord] = useState<BrandIdentityDraft | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [expandedSlideId, setExpandedSlideId] = useState<string>(DEFAULT_HERO_SLIDES[0].id);

  useEffect(() => {
    let active = true;
    const loadDraft = async () => {
      try {
        const existing = await fetchBrandIdentityDraftAdmin();
        if (!active) return;
        if (existing) {
          setDraftRecord(existing);
          setDraft({
            logoVariant: existing.logoVariant,
            slogan: existing.slogan,
            primaryColor: existing.primaryColor,
            accentColor: existing.accentColor,
            typographyDisplay: existing.typographyDisplay,
            typographyEditorial: existing.typographyEditorial,
            heroBannerDesktopUrl: existing.heroBannerDesktopUrl,
            heroBannerMobileUrl: existing.heroBannerMobileUrl,
            promoBannerUrl: existing.promoBannerUrl,
            heroSlidesDraft:
              existing.heroSlidesDraft && existing.heroSlidesDraft.length > 0
                ? existing.heroSlidesDraft
                : storeSettings?.publishedHeroSlides && storeSettings.publishedHeroSlides.length > 0
                  ? storeSettings.publishedHeroSlides
                  : DEFAULT_HERO_SLIDES,
          });
        }
      } catch {
        // Rascunho ainda não criado; manter defaults
      } finally {
        if (active) setLoadingDraft(false);
      }
    };
    void loadDraft();
    return () => {
      active = false;
    };
  }, [storeSettings?.publishedHeroSlides]);

  const handleUploadBanner = async (
    slot: 'desktop' | 'mobile' | 'promo',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      pushToast({
        type: 'error',
        title: 'Imagem demasiado grande',
        description: 'Utilize uma imagem até 4 MB.',
      });
      return;
    }
    setUploadingSlot(slot);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Erro ao ler ficheiro.'));
        reader.readAsDataURL(file);
      });
      const url = await uploadBoutiqueImage({
        dataUrl,
        provider: storageProvider,
        prefix: `identidade-${slot}`,
      });
      setDraft((prev) => ({
        ...prev,
        heroBannerDesktopUrl: slot === 'desktop' ? url : prev.heroBannerDesktopUrl,
        heroBannerMobileUrl: slot === 'mobile' ? url : prev.heroBannerMobileUrl,
        promoBannerUrl: slot === 'promo' ? url : prev.promoBannerUrl,
      }));
      pushToast({
        type: 'info',
        title: 'Banner carregado no rascunho privado',
        description: 'Ainda não está visível na loja pública até publicar.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro no upload do banner',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setUploadingSlot(null);
    }
  };

  const slidesDraft = draft.heroSlidesDraft ?? DEFAULT_HERO_SLIDES;

  const updateHeroSlide = (slideIndex: number, patch: Partial<HeroSlideConfig>) => {
    setDraft((prev) => {
      const current = [...(prev.heroSlidesDraft ?? DEFAULT_HERO_SLIDES)];
      const existing = current[slideIndex];
      if (!existing) return prev;
      current[slideIndex] = { ...existing, ...patch };
      return { ...prev, heroSlidesDraft: current };
    });
  };

  const moveHeroSlide = (slideIndex: number, direction: -1 | 1) => {
    const targetIndex = slideIndex + direction;
    setDraft((prev) => {
      const current = [...(prev.heroSlidesDraft ?? DEFAULT_HERO_SLIDES)];
      if (targetIndex < 0 || targetIndex >= current.length) return prev;
      const [moved] = current.splice(slideIndex, 1);
      current.splice(targetIndex, 0, moved);
      const reordered = current.map((item, idx) => ({ ...item, order: idx + 1 }));
      return { ...prev, heroSlidesDraft: reordered };
    });
  };

  const handleUploadSlideImage = async (
    slideIndex: number,
    viewport: 'desktop' | 'mobile',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      pushToast({
        type: 'error',
        title: 'Imagem demasiado grande',
        description: 'Utilize uma imagem até 4 MB.',
      });
      return;
    }
    const slotKey = `slide-${slideIndex}-${viewport}`;
    setUploadingSlot(slotKey);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Erro ao ler ficheiro.'));
        reader.readAsDataURL(file);
      });
      const url = await uploadBoutiqueImage({
        dataUrl,
        provider: storageProvider,
        prefix: `hero-slide-${slideIndex + 1}-${viewport}`,
      });
      updateHeroSlide(
        slideIndex,
        viewport === 'desktop'
          ? { desktopImageUrl: url, status: 'draft', publishedToStore: false }
          : { mobileImageUrl: url, status: 'draft', publishedToStore: false },
      );
      pushToast({
        type: 'info',
        title: `Fotografia ${viewport} atualizada no rascunho`,
        description: 'Publique quando estiver pronta para substituir o slide ativo na loja.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro no upload do slide',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      await saveBrandIdentityDraftAdmin(draft);
      const refreshed = await fetchBrandIdentityDraftAdmin();
      if (refreshed) setDraftRecord(refreshed);
      pushToast({
        type: 'success',
        title: 'Rascunho guardado privadamente',
        description: 'A loja pública permanece inalterada até aprovar e publicar.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Erro ao guardar rascunho',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishToStore = async () => {
    setPublishing(true);
    try {
      const nextSettings = await publishBrandIdentityToStoreAdmin({
        draft,
        currentSettings: storeSettings,
      });
      onSettingsSaved(nextSettings);
      await onReloadCatalog();
      pushToast({
        type: 'success',
        title: 'Identidade Visual publicada na loja pública',
        description: 'Os banners, slogan e logótipo aprovados estão agora visíveis aos clientes.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Falha ao publicar identidade',
        description: error instanceof Error ? error.message : 'Erro desconhecido.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyHex = async (hex: string, name: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      pushToast({
        type: 'success',
        title: `Cor ${hex} copiada`,
        description: `${name} pronta a colar.`,
      });
    } catch {
      pushToast({ type: 'info', title: `Código da cor: ${hex}` });
    }
  };

  return (
    <div className="space-y-12">
      {/* Secção de Gestão Rascunho vs Publicação */}
      <section className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#FAF5EF] pb-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#C49343]">
              <Lock className="w-3.5 h-3.5" />
              <span>Fluxo Privado — Rascunho → Aprovação → Loja Pública</span>
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#11100F]">
              Edição de Identidade &amp; Banners da Boutique
            </h2>
            <p className="text-xs text-[#50382D]">
              As alterações guardadas como rascunho ficam isoladas em{' '}
              <code>brandIdentityDraft/current</code> e nunca modificam a loja pública até
              aprovar e publicar explicitamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={savingDraft || loadingDraft}
              onClick={() => void handleSaveDraft()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#11100F] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingDraft ? 'A guardar...' : 'Guardar Rascunho'}</span>
            </button>
            <button
              type="button"
              disabled={publishing || loadingDraft}
              onClick={() => void handlePublishToStore()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-50"
            >
              <Rocket className="w-4 h-4" />
              <span>{publishing ? 'A publicar...' : 'Aprovar e Publicar na Loja'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-1">
            <p className="font-semibold text-[#11100F] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C49343]" />
              <span>Estado do Rascunho Administrativo</span>
            </p>
            <p className="text-[#50382D]">
              {draftRecord
                ? `Último rascunho gravado em ${formatFirestoreTimestamp(draftRecord.updatedAt)} por ${draftRecord.updatedByEmail}.`
                : 'Ainda sem rascunho guardado — a apresentar os valores base.'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#ECF8F0] border border-[#BCE3C8] space-y-1">
            <p className="font-semibold text-[#1F6A3C] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Estado Publicado na Loja Pública</span>
            </p>
            <p className="text-[#1F6A3C]">
              {storeSettings?.publishedIdentityUpdatedAt
                ? `Publicado em ${new Date(storeSettings.publishedIdentityUpdatedAt).toLocaleString('pt-AO')}.`
                : 'A usar identidade editorial base da boutique.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Slogan da Boutique (Rascunho)
            </label>
            <input
              type="text"
              maxLength={100}
              value={draft.slogan}
              onChange={(e) => setDraft((prev) => ({ ...prev, slogan: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#50382D] mb-1">
              Variante de Logótipo
            </label>
            <select
              value={draft.logoVariant}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  logoVariant: e.target.value as 'horizontal' | 'vertical' | 'emblem',
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm"
            >
              <option value="horizontal">Horizontal Boutique</option>
              <option value="vertical">Vertical Editorial</option>
              <option value="emblem">Emblema VA</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">Cor Primária</label>
              <input
                type="text"
                maxLength={20}
                value={draft.primaryColor}
                onChange={(e) => setDraft((prev) => ({ ...prev, primaryColor: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">Cor Dourada</label>
              <input
                type="text"
                maxLength={20}
                value={draft.accentColor}
                onChange={(e) => setDraft((prev) => ({ ...prev, accentColor: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* Banners Rascunho */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {(
            [
              {
                slot: 'desktop' as const,
                title: 'Banner Hero Desktop (16:9)',
                url: draft.heroBannerDesktopUrl,
              },
              {
                slot: 'mobile' as const,
                title: 'Banner Hero Mobile (9:16)',
                url: draft.heroBannerMobileUrl,
              },
              {
                slot: 'promo' as const,
                title: 'Banner Promocional Home',
                url: draft.promoBannerUrl,
              },
            ]
          ).map((item) => (
            <div
              key={item.slot}
              className="border border-[#EBD5C1] rounded-xl overflow-hidden bg-[#FAF5EF]/50 flex flex-col justify-between"
            >
              <div className="aspect-16/9 bg-[#11100F] overflow-hidden">
                <SafeImage
                  src={item.url}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#11100F]">{item.title}</p>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C49343] bg-white text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#C49343]" />
                  <span>{uploadingSlot === item.slot ? 'A enviar...' : 'Substituir'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadBanner(item.slot, e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        {/* Editor de Slides da Hero Cinematográfica (Rascunho -> Aprovação -> Loja Pública) */}
        <div className="pt-4 border-t border-[#FAF5EF] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#11100F]">
                Slides da Hero Section Editorial ({slidesDraft.length})
              </h3>
              <p className="text-xs text-[#50382D]">
                Edite títulos, descrições, botões, fotografias desktop/mobile e ordem. Apenas
                slides ativos ficam visíveis na loja pública após clicar em &ldquo;Aprovar e
                Publicar na Loja&rdquo;.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {slidesDraft.map((slide, idx) => {
              const isOpen = expandedSlideId === slide.id;
              return (
                <div
                  key={slide.id}
                  className="border border-[#EBD5C1] rounded-xl overflow-hidden bg-[#FAF5EF]/40"
                >
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
                    <button
                      type="button"
                      onClick={() => setExpandedSlideId(isOpen ? '' : slide.id)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1"
                    >
                      <span className="w-7 h-7 rounded-lg bg-[#11100F] text-[#E5BD70] text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#11100F] truncate">
                          {slide.title}
                        </p>
                        <p className="text-xs text-[#50382D] truncate">
                          {slide.eyebrow} · Botão: {slide.ctaLabel} ({slide.ctaTargetValue})
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Mover slide para cima"
                        disabled={idx === 0}
                        onClick={() => moveHeroSlide(idx, -1)}
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:bg-[#FAF5EF] disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Mover slide para baixo"
                        disabled={idx === slidesDraft.length - 1}
                        onClick={() => moveHeroSlide(idx, 1)}
                        className="p-2 rounded-lg border border-[#EBD5C1] text-[#50382D] hover:bg-[#FAF5EF] disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateHeroSlide(idx, { active: !slide.active })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          slide.active
                            ? 'bg-[#ECF8F0] border-[#BCE3C8] text-[#1F6A3C]'
                            : 'bg-[#FAF5EF] border-[#EBD5C1] text-[#50382D]'
                        }`}
                      >
                        {slide.active ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{slide.active ? 'Ativo' : 'Inativo'}</span>
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="p-4 border-t border-[#EBD5C1] space-y-4 bg-[#FAF5EF]/60">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Subtítulo Superior (Eyebrow)
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={slide.eyebrow}
                            onChange={(e) =>
                              updateHeroSlide(idx, { eyebrow: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Título Principal
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={slide.title}
                            onChange={(e) => updateHeroSlide(idx, { title: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Subtítulo Editorial (Opcional)
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={slide.subtitle ?? ''}
                            onChange={(e) =>
                              updateHeroSlide(idx, { subtitle: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                          Texto Descritivo
                        </label>
                        <textarea
                          rows={2}
                          maxLength={240}
                          value={slide.description}
                          onChange={(e) =>
                            updateHeroSlide(idx, { description: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Texto do Botão (CTA)
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={slide.ctaLabel}
                            onChange={(e) =>
                              updateHeroSlide(idx, { ctaLabel: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Tipo de Destino
                          </label>
                          <select
                            value={slide.ctaTargetType}
                            onChange={(e) =>
                              updateHeroSlide(idx, {
                                ctaTargetType: e.target.value as HeroSlideTargetType,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs"
                          >
                            <option value="route">Página da Loja</option>
                            <option value="category">Categoria de Produtos</option>
                            <option value="whatsapp">WhatsApp Direto</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#50382D] mb-1">
                            Destino (Rota ou ID Categoria)
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={slide.ctaTargetValue}
                            onChange={(e) =>
                              updateHeroSlide(idx, { ctaTargetValue: e.target.value })
                            }
                            placeholder="ex: produtos ou brincos"
                            className="w-full px-3 py-2 rounded-lg bg-white border border-[#EBD5C1] text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        <div className="bg-white border border-[#EBD5C1] rounded-lg p-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-16 h-10 rounded overflow-hidden bg-[#11100F] shrink-0">
                              <SafeImage
                                src={slide.desktopImageUrl}
                                alt={`${slide.title} Desktop`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="text-xs font-medium text-[#11100F] truncate">
                              Imagem Desktop (16:9)
                            </span>
                          </div>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C49343] text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5 text-[#C49343]" />
                            <span>
                              {uploadingSlot === `slide-${idx}-desktop`
                                ? 'A enviar...'
                                : 'Alterar'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => void handleUploadSlideImage(idx, 'desktop', e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div className="bg-white border border-[#EBD5C1] rounded-lg p-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-14 rounded overflow-hidden bg-[#11100F] shrink-0">
                              <SafeImage
                                src={slide.mobileImageUrl}
                                alt={`${slide.title} Mobile`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="text-xs font-medium text-[#11100F] truncate">
                              Imagem Mobile (9:16)
                            </span>
                          </div>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C49343] text-[11px] font-semibold text-[#11100F] hover:bg-[#FAF5EF] cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5 text-[#C49343]" />
                            <span>
                              {uploadingSlot === `slide-${idx}-mobile`
                                ? 'A enviar...'
                                : 'Alterar'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => void handleUploadSlideImage(idx, 'mobile', e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Paleta Oficial */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Paleta Cromática Oficial
          </h2>
          <p className="text-sm text-[#50382D] mt-1">
            Clique em qualquer cartão para copiar o código hexadecimal.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DESIGN_TOKENS.colors.map((color) => (
            <button
              key={color.token}
              type="button"
              onClick={() => void handleCopyHex(color.hex, color.name)}
              className="group bg-white border border-[#EBD5C1] rounded-xl overflow-hidden text-left hover:border-[#C49343] transition-colors"
            >
              <div
                className="h-20 w-full border-b border-[#EBD5C1]/60"
                style={{ backgroundColor: color.hex }}
              />
              <div className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#11100F]">{color.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-[#50382D] group-hover:text-[#C49343]">
                    {color.hex}
                    <Copy className="w-3 h-3" />
                  </span>
                </div>
                <p className="text-xs text-[#50382D]">{color.role}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 8 Variações do Logótipo SVG */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Pacote Vetorial de Logótipos &amp; Ornamentos (8 Variações)
          </h2>
          <p className="text-sm text-[#50382D] mt-1">
            Uso exclusivo administrativo para embalagens, recibos, etiquetas e campanhas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {LOGO_VARIATIONS.map((item) => {
            const svgId = `vass-admin-svg-${item.variant}`;
            return (
              <div
                key={item.variant}
                className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div
                  className={`h-52 p-6 flex items-center justify-center border-b border-[#EBD5C1]/60 ${item.surfaceClass}`}
                >
                  <BrandLogoSvg
                    id={svgId}
                    variant={item.variant}
                    className="max-h-40 w-auto max-w-full"
                  />
                </div>
                <div className="p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-[#11100F]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#50382D] mt-0.5">{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      downloadSvgById(svgId, item.filename);
                      pushToast({
                        type: 'success',
                        title: `${item.filename} descarregado`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#11100F] text-white text-xs font-medium hover:bg-[#50382D] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Referência & Ativos Editoriais Base */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#11100F]">
            Ativos Editoriais Base de Referência
          </h2>
          <p className="text-sm text-[#50382D]">
            Separados do inventário de venda direta.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden">
            <div className="aspect-4/3 bg-[#11100F]">
              <SafeImage
                src={VISUAL_ASSETS.referenceLogo}
                alt="Logótipo original enviado pelo proprietário"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="p-4">
              <p className="text-xs text-[#C49343] font-semibold">Referência Original</p>
              <p className="text-sm font-semibold text-[#11100F] mt-0.5">
                Logótipo Base do Proprietário
              </p>
            </div>
          </div>

          {EDITORIAL_CAMPAIGN_ASSETS.map((asset) => (
            <div
              key={asset.id}
              className="bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden"
            >
              <div className="aspect-4/3 bg-[#FAF5EF]">
                <SafeImage
                  src={asset.imageUrl}
                  alt={asset.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <p className="text-xs text-[#50382D] uppercase tracking-wider">
                  {asset.kind} · {asset.aspect}
                </p>
                <p className="text-sm font-semibold text-[#11100F] mt-0.5">{asset.title}</p>
                <p className="text-xs text-[#50382D] mt-1">{asset.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
