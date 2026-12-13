import type { Transition, Variants } from 'motion/react';

/**
 * Sistema formal de tokens de movimento VASS-ACESSÓRIOS.
 * Linguagem visual inspirada em casas de alta joalharia e revistas editoriais:
 * desaceleração sedosa, zero ressaltos genéricos, exclusivamente compositor-friendly.
 */
export const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EDITORIAL_SETTLE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const MOTION_DURATION = {
  instant: 0.14,
  fast: 0.2,
  normal: 0.32,
  editorial: 0.44,
  portraitReveal: 0.56,
  drawer: 0.28,
} as const;

export const MOTION_DELAY = {
  none: 0,
  micro: 0.04,
  kicker: 0.04,
  headline: 0.1,
  slogan: 0.16,
  copy: 0.22,
  cta: 0.28,
} as const;

export const MOTION_STAGGER = {
  tight: 0.035,
  normal: 0.05,
  editorial: 0.065,
} as const;

export const FAST_TRANSITION: Transition = {
  duration: MOTION_DURATION.fast,
  ease: LUXURY_EASE,
};

export const EDITORIAL_TRANSITION: Transition = {
  duration: MOTION_DURATION.editorial,
  ease: LUXURY_EASE,
};

export const TRANSITION_PRESETS = {
  fast: FAST_TRANSITION,
  normal: {
    duration: MOTION_DURATION.normal,
    ease: LUXURY_EASE,
  } satisfies Transition,
  editorial: EDITORIAL_TRANSITION,
  portrait: {
    duration: MOTION_DURATION.portraitReveal,
    ease: EDITORIAL_SETTLE_EASE,
  } satisfies Transition,
  layoutIndicator: {
    duration: 0.24,
    ease: LUXURY_EASE,
  } satisfies Transition,
};

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.editorial, ease: LUXURY_EASE },
  },
};

export const editorialReveal: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.editorial,
      delay: typeof delay === 'number' ? delay : 0,
      ease: LUXURY_EASE,
    },
  }),
};

export const staggerGrid: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: MOTION_STAGGER.normal,
      delayChildren: 0.03,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.normal, ease: LUXURY_EASE },
  },
};

export const drawerBackdrop: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.22, ease: LUXURY_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.18, ease: LUXURY_EASE },
  },
};

export const drawerSlide: Variants = {
  hidden: { x: '100%' },
  visible: {
    x: 0,
    transition: { duration: MOTION_DURATION.drawer, ease: LUXURY_EASE },
  },
  exit: {
    x: '100%',
    transition: { duration: 0.22, ease: LUXURY_EASE },
  },
};

export const drawerSlideLeft: Variants = {
  hidden: { x: '-100%' },
  visible: {
    x: 0,
    transition: { duration: MOTION_DURATION.drawer, ease: LUXURY_EASE },
  },
  exit: {
    x: '-100%',
    transition: { duration: 0.2, ease: LUXURY_EASE },
  },
};

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.26, ease: LUXURY_EASE },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.16, ease: LUXURY_EASE },
  },
};

export const tabPanelTransition: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: LUXURY_EASE },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.14, ease: LUXURY_EASE },
  },
};

export const toastTransition: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.24, ease: LUXURY_EASE },
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.98,
    transition: { duration: 0.16, ease: LUXURY_EASE },
  },
};
