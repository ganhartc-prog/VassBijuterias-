import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { LUXURY_EASE } from '../animations/motionPresets';
import { DEFAULT_HERO_SLIDES } from '../config/brand';
import type { AppRoute, HeroSlideConfig, HeroSlideZoomStyle, StoreSettings } from '../types';
import { buildWhatsAppContactUrl, isSafeMediaUrl } from '../utils/formatters';
import { SafeImage } from './SafeImage';

export const HERO_SLIDE_DURATION_MS = 6000;
export const HERO_CROSSFADE_DURATION_S = 1.0;

interface HeroCinematicSliderProps {
  storeSettings?: StoreSettings | null;
  onNavigate: (route: AppRoute) => void;
  onOpenCatalogWithCategory: (categoryId: string) => void;
}

/**
 * Seleciona exclusivamente os slides ativos, aprovados e publicados para a loja pública,
 * preservando compatibilidade com banners publicados via Identidade Visual.
 */
export function resolvePublishedHeroSlides(storeSettings?: StoreSettings | null): HeroSlideConfig[] {
  const customSlides = storeSettings?.publishedHeroSlides;
  if (Array.isArray(customSlides) && customSlides.length > 0) {
    const approvedAndActive = customSlides
      .filter((slide) => slide.active && slide.status === 'approved' && slide.publishedToStore)
      .sort((a, b) => a.order - b.order)
      .map((slide, idx) => {
        const fallback = DEFAULT_HERO_SLIDES[idx] ?? DEFAULT_HERO_SLIDES[0];
        return {
          ...slide,
          desktopImageUrl: isSafeMediaUrl(slide.desktopImageUrl)
            ? slide.desktopImageUrl
            : fallback.desktopImageUrl,
          mobileImageUrl: isSafeMediaUrl(slide.mobileImageUrl)
            ? slide.mobileImageUrl
            : fallback.mobileImageUrl,
        };
      });
    if (approvedAndActive.length > 0) {
      return approvedAndActive;
    }
  }

  return DEFAULT_HERO_SLIDES.map((slide, idx) => {
    if (idx === 0) {
      const customDesktop = storeSettings?.publishedHeroDesktopUrl;
      const customMobile = storeSettings?.publishedHeroMobileUrl;
      return {
        ...slide,
        desktopImageUrl:
          customDesktop && isSafeMediaUrl(customDesktop) ? customDesktop : slide.desktopImageUrl,
        mobileImageUrl:
          customMobile && isSafeMediaUrl(customMobile) ? customMobile : slide.mobileImageUrl,
      };
    }
    return slide;
  });
}

function getZoomKeyframes(zoomStyle: HeroSlideZoomStyle | undefined, reduced: boolean) {
  if (reduced) {
    return {
      initial: { scale: 1, x: '0%' },
      animate: { scale: 1, x: '0%' },
    };
  }
  switch (zoomStyle) {
    case 'ken_burns_out':
      return {
        initial: { scale: 1.06, x: '-0.8%' },
        animate: { scale: 1.0, x: '0%' },
      };
    case 'drift_left':
      return {
        initial: { scale: 1.02, x: '0.8%' },
        animate: { scale: 1.055, x: '-0.9%' },
      };
    case 'drift_right':
      return {
        initial: { scale: 1.02, x: '-0.9%' },
        animate: { scale: 1.055, x: '0.8%' },
      };
    case 'ken_burns_in':
    default:
      return {
        initial: { scale: 1.0, x: '0%' },
        animate: { scale: 1.055, x: '-0.6%' },
      };
  }
}

function getDesktopFocalClass(focalPoint?: string): string {
  switch (focalPoint) {
    case '75% 48%':
      return 'object-[75%_48%]';
    case '78% 28%':
      return 'object-[78%_28%]';
    case '78% 45%':
      return 'object-[78%_45%]';
    case '80% 35%':
    default:
      return 'object-[80%_35%]';
  }
}

function getMobileFocalClass(focalPoint?: string): string {
  switch (focalPoint) {
    case '68% 36%':
      return 'object-[68%_36%]';
    case '50% 16%':
      return 'object-[50%_16%]';
    case '72% 40%':
      return 'object-[72%_40%]';
    case '50% 18%':
    default:
      return 'object-[50%_18%]';
  }
}

export function HeroCinematicSlider({
  storeSettings,
  onNavigate,
  onOpenCatalogWithCategory,
}: HeroCinematicSliderProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const slides = useMemo(() => resolvePublishedHeroSlides(storeSettings), [storeSettings]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusedWithin, setIsFocusedWithin] = useState(false);
  const [isTouchHolding, setIsTouchHolding] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  );

  const heroSectionRef = useRef<HTMLDivElement | null>(null);
  const desktopProgressBarRef = useRef<HTMLSpanElement | null>(null);
  const mobileProgressBarRef = useRef<HTMLSpanElement | null>(null);
  const elapsedMsRef = useRef(0);
  const lastFrameTsRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const transitionGuardUntilRef = useRef<number>(0);

  const safeIndex = activeIndex >= slides.length ? 0 : activeIndex;
  const activeSlide = slides[safeIndex] ?? slides[0];
  const hasMultipleSlides = slides.length > 1;
  const isPaused = isHovered || isFocusedWithin || isTouchHolding || isTabHidden;

  // Parallax vertical discreto controlado no scroll
  const { scrollYProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const desktopParallaxY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? ['0%', '0%'] : ['0%', '6%'],
  );

  const resetProgressBars = useCallback(() => {
    elapsedMsRef.current = 0;
    lastFrameTsRef.current = null;
    if (desktopProgressBarRef.current) {
      desktopProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    if (mobileProgressBarRef.current) {
      mobileProgressBarRef.current.style.transform = 'scaleX(0)';
    }
  }, []);

  const goToSlide = useCallback(
    (targetIndex: number, { bypassLock = false }: { bypassLock?: boolean } = {}) => {
      if (!hasMultipleSlides) return;
      const now = Date.now();
      if (!bypassLock && now < transitionGuardUntilRef.current) {
        return;
      }
      transitionGuardUntilRef.current = now + 320;
      const normalized = ((targetIndex % slides.length) + slides.length) % slides.length;
      resetProgressBars();
      setActiveIndex(normalized);
    },
    [hasMultipleSlides, resetProgressBars, slides.length],
  );

  const goToNext = useCallback(() => {
    goToSlide(safeIndex + 1);
  }, [goToSlide, safeIndex]);

  const goToPrev = useCallback(() => {
    goToSlide(safeIndex - 1);
  }, [goToSlide, safeIndex]);

  // Preload imediato da primeira fotografia (desktop e mobile) + pré-carregamento do slide seguinte
  useEffect(() => {
    if (typeof window === 'undefined' || slides.length === 0) return;

    const first = slides[0];
    const preloadUrls = new Set<string>([first.desktopImageUrl, first.mobileImageUrl]);

    const next = slides[(safeIndex + 1) % slides.length];
    if (next) {
      preloadUrls.add(next.desktopImageUrl);
      preloadUrls.add(next.mobileImageUrl);
    }

    const preloadedImages: HTMLImageElement[] = [];
    preloadUrls.forEach((url) => {
      if (!url) return;
      const img = new window.Image();
      img.decoding = 'async';
      img.src = url;
      preloadedImages.push(img);
    });

    return () => {
      preloadedImages.forEach((img) => {
        img.src = '';
      });
    };
  }, [safeIndex, slides]);

  // Pausar automaticamente quando o separador do navegador não estiver visível
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      const hidden = document.visibilityState === 'hidden';
      setIsTabHidden(hidden);
      if (!hidden) {
        lastFrameTsRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Ciclo rAF limpo para reprodução automática (6s) e barra de progresso sincronizada
  useEffect(() => {
    if (!hasMultipleSlides || isPaused || prefersReducedMotion) {
      lastFrameTsRef.current = null;
      return;
    }

    let frameId = 0;

    const tick = (timestamp: number) => {
      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = timestamp;
      }
      const delta = Math.min(120, Math.max(0, timestamp - lastFrameTsRef.current));
      lastFrameTsRef.current = timestamp;

      elapsedMsRef.current += delta;
      const ratio = Math.min(1, elapsedMsRef.current / HERO_SLIDE_DURATION_MS);

      if (desktopProgressBarRef.current) {
        desktopProgressBarRef.current.style.transform = `scaleX(${ratio})`;
      }
      if (mobileProgressBarRef.current) {
        mobileProgressBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      if (elapsedMsRef.current >= HERO_SLIDE_DURATION_MS) {
        resetProgressBars();
        setActiveIndex((prev) => (prev + 1) % slides.length);
        return;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      lastFrameTsRef.current = null;
    };
  }, [hasMultipleSlides, isPaused, prefersReducedMotion, resetProgressBars, safeIndex, slides.length]);

  const handlePrimaryAction = useCallback(
    (slide: HeroSlideConfig) => {
      if (slide.ctaTargetType === 'category' && slide.ctaTargetValue) {
        onOpenCatalogWithCategory(slide.ctaTargetValue);
        return;
      }
      if (slide.ctaTargetType === 'whatsapp') {
        const waUrl = buildWhatsAppContactUrl(
          `Olá VASS-ACESSÓRIOS! Vi o destaque "${slide.title}" e gostaria de saber mais.`,
          storeSettings?.whatsapp,
        );
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      const routeMap: Record<string, AppRoute> = {
        boutique: 'boutique',
        produtos: 'produtos',
        sobre: 'sobre',
        contactos: 'contactos',
        conta: 'conta',
      };
      onNavigate(routeMap[slide.ctaTargetValue] ?? 'produtos');
    },
    [onNavigate, onOpenCatalogWithCategory, storeSettings?.whatsapp],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasMultipleSlides) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrev();
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToSlide(0, { bypassLock: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      goToSlide(slides.length - 1, { bypassLock: true });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    setIsTouchHolding(true);
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsTouchHolding(false);
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !hasMultipleSlides) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) {
        goToSlide(safeIndex + 1, { bypassLock: true });
      } else {
        goToSlide(safeIndex - 1, { bypassLock: true });
      }
    }
  };

  const zoomMotion = getZoomKeyframes(activeSlide.zoomStyle, prefersReducedMotion);
  const crossfadeDuration = prefersReducedMotion ? 0.25 : HERO_CROSSFADE_DURATION_S;
  const formattedCounter = `${String(safeIndex + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;

  return (
    <div
      ref={heroSectionRef}
      role="region"
      aria-roledescription="carrossel editorial"
      aria-label="Campanha principal VASS-ACESSÓRIOS"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsFocusedWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusedWithin(false);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => setIsTouchHolding(false)}
      className="relative bg-[#FAF5EF] select-none outline-none focus-visible:ring-2 focus-visible:ring-[#C49343] focus-visible:ring-inset"
    >
      {/* Leitor de ecrã discreto para mudanças de slide */}
      <span className="sr-only" aria-live="polite">
        Slide {safeIndex + 1} de {slides.length}: {activeSlide.title}
      </span>

      {/* ===================== DESKTOP & TABLET (md+) ===================== */}
      <div className="hidden md:block relative overflow-hidden bg-[#FAF5EF]">
        <div className="relative h-[530px] lg:h-[610px] xl:h-[650px] w-full overflow-hidden">
          {/* Camada Fotográfica com Crossfade e Profundidade Cinematográfica */}
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={activeSlide.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: crossfadeDuration, ease: LUXURY_EASE }}
              style={{ y: desktopParallaxY }}
              className="absolute inset-0 will-change-transform"
            >
              <motion.div
                initial={zoomMotion.initial}
                animate={zoomMotion.animate}
                transition={{
                  duration: prefersReducedMotion ? 0.1 : 7.2,
                  ease: 'easeOut',
                }}
                className="w-full h-full will-change-transform"
              >
                <SafeImage
                  src={activeSlide.desktopImageUrl}
                  alt={activeSlide.imageAlt}
                  priority={safeIndex === 0}
                  className={`w-full h-full object-cover ${getDesktopFocalClass(activeSlide.focalPointDesktop)}`}
                />
              </motion.div>

              {/* Camada de Iluminação, Contraste Editorial e Profundidade */}
              <div
                aria-hidden="true"
                className={
                  activeSlide.scrimTone === 'champagne_editorial'
                    ? 'absolute inset-0 bg-gradient-to-r from-[#FAF5EF] from-24% via-[#FAF5EF]/95 via-48% to-transparent to-82%'
                    : 'absolute inset-0 bg-gradient-to-r from-[#FAF5EF] from-22% via-[#FAF5EF]/96 via-46% to-transparent to-80%'
                }
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_76%_24%,rgba(229,189,112,0.14),transparent_52%)]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#FAF5EF]/82 via-[#FAF5EF]/30 to-transparent"
              />
            </motion.div>
          </AnimatePresence>

          {/* Conteúdo Editorial Posicionado */}
          <div className="relative z-10 h-full max-w-7xl mx-auto px-8 lg:px-12 flex items-center">
            <div className="w-full max-w-[460px] lg:max-w-[540px] pb-10">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSlide.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -6 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.15 : 0.34,
                    ease: LUXURY_EASE,
                  }}
                  className="space-y-4 lg:space-y-5"
                >
                  <motion.p
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.15 : 0.48,
                      delay: prefersReducedMotion ? 0 : 0.12,
                      ease: LUXURY_EASE,
                    }}
                    className="text-[11px] lg:text-xs uppercase tracking-[0.24em] text-[#50382D] font-semibold"
                  >
                    {activeSlide.eyebrow}
                  </motion.p>

                  <div className="overflow-hidden">
                    <motion.h1
                      initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 22 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: prefersReducedMotion ? 0.15 : 0.62,
                        delay: prefersReducedMotion ? 0 : 0.22,
                        ease: LUXURY_EASE,
                      }}
                      className="font-display text-3xl md:text-[2.5rem] lg:text-[3.35rem] font-semibold text-[#11100F] leading-[1.09] tracking-[-0.01em] text-balance"
                    >
                      {activeSlide.title}
                    </motion.h1>
                  </div>

                  {activeSlide.subtitle && (
                    <motion.p
                      initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: prefersReducedMotion ? 0.15 : 0.56,
                        delay: prefersReducedMotion ? 0 : 0.34,
                        ease: LUXURY_EASE,
                      }}
                      className="font-editorial italic text-2xl lg:text-[1.95rem] text-[#7A5114] leading-snug"
                    >
                      {activeSlide.subtitle}
                    </motion.p>
                  )}

                  <motion.p
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.15 : 0.54,
                      delay: prefersReducedMotion ? 0 : 0.42,
                      ease: LUXURY_EASE,
                    }}
                    className="text-sm lg:text-base text-[#3F2A20] leading-relaxed max-w-md font-medium"
                  >
                    {activeSlide.description}
                  </motion.p>

                  <motion.div
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.15 : 0.52,
                      delay: prefersReducedMotion ? 0 : 0.54,
                      ease: LUXURY_EASE,
                    }}
                    className="pt-2 flex flex-wrap items-center gap-3.5"
                  >
                    <motion.button
                      whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                      type="button"
                      onClick={() => handlePrimaryAction(activeSlide)}
                      className="group/cta inline-flex items-center gap-2.5 min-h-[44px] px-6 py-3 rounded-lg bg-[#11100F] text-[#FAF5EF] text-sm font-semibold hover:bg-[#50382D] transition-colors whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <span>{activeSlide.ctaLabel}</span>
                      <ArrowRight className="w-4 h-4 text-[#E5BD70] transition-transform duration-200 group-hover/cta:translate-x-1" />
                    </motion.button>

                    {activeSlide.secondaryCtaLabel && (
                      <a
                        href={buildWhatsAppContactUrl(undefined, storeSettings?.whatsapp)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center min-h-[44px] px-5 py-3 rounded-lg border border-[#11100F]/18 bg-white/80 backdrop-blur-xs text-sm font-medium text-[#11100F] hover:bg-white hover:border-[#C49343] transition-colors whitespace-nowrap shrink-0"
                      >
                        {activeSlide.secondaryCtaLabel}
                      </a>
                    )}
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Barra Discreta de Controlos & Indicadores (Desktop/Tablet) */}
          {hasMultipleSlides && (
            <div className="absolute inset-x-0 bottom-5 z-20 max-w-7xl mx-auto px-8 lg:px-12 flex items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <span className="text-xs font-medium tracking-[0.18em] text-[#50382D] tabular-nums">
                  {formattedCounter}
                </span>

                <div
                  role="tablist"
                  aria-label="Selecionar slide editorial"
                  className="flex items-center gap-2"
                >
                  {slides.map((slide, idx) => {
                    const isActive = idx === safeIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Ir para slide ${idx + 1}: ${slide.title}`}
                        onClick={() => goToSlide(idx, { bypassLock: true })}
                        className="group py-2 px-0.5 flex items-center cursor-pointer focus-visible:outline-none"
                      >
                        <span
                          className={`relative block h-[3px] rounded-full overflow-hidden transition-all duration-300 ${
                            isActive
                              ? 'w-12 bg-[#11100F]/20'
                              : 'w-5 bg-[#50382D]/25 group-hover:bg-[#C49343]/60'
                          }`}
                        >
                          {isActive && (
                            <span
                              ref={desktopProgressBarRef}
                              style={{ transformOrigin: 'left center', transform: 'scaleX(0)' }}
                              className="absolute inset-0 bg-gradient-to-r from-[#C49343] to-[#E5BD70] will-change-transform"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Slide anterior"
                  onClick={goToPrev}
                  className="w-10 h-10 rounded-full border border-[#11100F]/15 bg-white/85 backdrop-blur-xs text-[#11100F] flex items-center justify-center hover:border-[#C49343] hover:text-[#C49343] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Slide seguinte"
                  onClick={goToNext}
                  className="w-10 h-10 rounded-full border border-[#11100F]/15 bg-white/85 backdrop-blur-xs text-[#11100F] flex items-center justify-center hover:border-[#C49343] hover:text-[#C49343] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ===================== MOBILE VERTICAL EDITORIAL (< md) ===================== */}
      <div className="md:hidden relative overflow-hidden bg-[#FAF5EF]">
        <div className="relative h-[600px] sm:h-[630px] w-full overflow-hidden">
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={`mob-${activeSlide.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: crossfadeDuration, ease: LUXURY_EASE }}
              className="absolute inset-0 will-change-transform"
            >
              <motion.div
                initial={zoomMotion.initial}
                animate={zoomMotion.animate}
                transition={{
                  duration: prefersReducedMotion ? 0.1 : 7.2,
                  ease: 'easeOut',
                }}
                className="w-full h-full will-change-transform"
              >
                <SafeImage
                  src={activeSlide.mobileImageUrl || activeSlide.desktopImageUrl}
                  alt={activeSlide.imageAlt}
                  priority={safeIndex === 0}
                  className={`w-full h-full object-cover ${getMobileFocalClass(activeSlide.focalPointMobile)}`}
                />
              </motion.div>

              {/* Scrim vertical equilibrado: preserva rosto/jóias no topo e garante contraste na base */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#FAF5EF] from-38% via-[#FAF5EF]/95 via-54% to-transparent to-82%"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(229,189,112,0.10),transparent_55%)]"
              />
            </motion.div>
          </AnimatePresence>

          {/* Texto Editorial & Controlos Mobile */}
          <div className="relative z-10 h-full flex flex-col justify-end px-5 pb-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`mob-copy-${activeSlide.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={{ duration: prefersReducedMotion ? 0.12 : 0.28, ease: LUXURY_EASE }}
                className="space-y-2.5"
              >
                <motion.p
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.12 : 0.42,
                    delay: prefersReducedMotion ? 0 : 0.08,
                    ease: LUXURY_EASE,
                  }}
                  className="text-[11px] uppercase tracking-[0.2em] text-[#50382D] font-semibold"
                >
                  {activeSlide.eyebrow}
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.12 : 0.52,
                    delay: prefersReducedMotion ? 0 : 0.18,
                    ease: LUXURY_EASE,
                  }}
                  className="font-display text-[1.85rem] sm:text-3xl font-semibold text-[#11100F] leading-[1.12] text-balance"
                >
                  {activeSlide.title}
                </motion.h1>

                {activeSlide.subtitle && (
                  <motion.p
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.12 : 0.48,
                      delay: prefersReducedMotion ? 0 : 0.26,
                      ease: LUXURY_EASE,
                    }}
                    className="font-editorial italic text-xl text-[#7A5114]"
                  >
                    {activeSlide.subtitle}
                  </motion.p>
                )}

                <motion.p
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.12 : 0.45,
                    delay: prefersReducedMotion ? 0 : 0.34,
                    ease: LUXURY_EASE,
                  }}
                  className="text-sm text-[#3F2A20] font-medium leading-relaxed max-w-sm"
                >
                  {activeSlide.description}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.12 : 0.44,
                    delay: prefersReducedMotion ? 0 : 0.44,
                    ease: LUXURY_EASE,
                  }}
                  className="pt-1.5 flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handlePrimaryAction(activeSlide)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#11100F] text-[#FAF5EF] text-sm font-semibold active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
                  >
                    <span>{activeSlide.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 text-[#E5BD70]" />
                  </button>

                  {activeSlide.secondaryCtaLabel && (
                    <a
                      href={buildWhatsAppContactUrl(undefined, storeSettings?.whatsapp)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center min-h-[44px] px-4 py-2.5 rounded-lg bg-white/90 border border-[#EBD5C1] text-sm font-medium text-[#11100F] whitespace-nowrap shrink-0"
                    >
                      WhatsApp
                    </a>
                  )}
                </motion.div>
              </motion.div>
            </AnimatePresence>

            {/* Indicadores & Navegação Touch Mobile */}
            {hasMultipleSlides && (
              <div className="pt-4 mt-3 border-t border-[#EBD5C1]/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-medium tracking-[0.16em] text-[#50382D] tabular-nums">
                    {formattedCounter}
                  </span>
                  <div className="flex items-center gap-1.5" role="tablist" aria-label="Slides mobile">
                    {slides.map((slide, idx) => {
                      const isActive = idx === safeIndex;
                      return (
                        <button
                          key={`mob-dot-${slide.id}`}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={`Slide ${idx + 1}: ${slide.title}`}
                          onClick={() => goToSlide(idx, { bypassLock: true })}
                          className="py-2 px-0.5 flex items-center"
                        >
                          <span
                            className={`relative block h-[3px] rounded-full overflow-hidden transition-all duration-300 ${
                              isActive ? 'w-9 bg-[#11100F]/20' : 'w-4 bg-[#50382D]/25'
                            }`}
                          >
                            {isActive && (
                              <span
                                ref={mobileProgressBarRef}
                                style={{ transformOrigin: 'left center', transform: 'scaleX(0)' }}
                                className="absolute inset-0 bg-gradient-to-r from-[#C49343] to-[#E5BD70] will-change-transform"
                              />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Slide anterior"
                    onClick={goToPrev}
                    className="w-11 h-11 rounded-full border border-[#EBD5C1] bg-white/90 text-[#11100F] flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Slide seguinte"
                    onClick={goToNext}
                    className="w-11 h-11 rounded-full border border-[#EBD5C1] bg-white/90 text-[#11100F] flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
