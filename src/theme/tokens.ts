/**
 * RESOLVE AI — Centralized Design Tokens
 * Master Visual Specification (Phase 1 Governance)
 *
 * Do not arbitrarily alter the approved colour palette, typography,
 * or Aurora Bloom visual identity in subsequent development phases.
 */

import type { AppLanguage as CentralizedAppLanguage } from '@/src/i18n/languages';

export const RESOLVE_COLORS = {
  midnight: '#171226',
  irisPurple: '#6850C5',
  irisPurpleHover: '#5942B3',
  irisPurpleDeep: '#4B369E',
  lavender: '#C5B5FF',
  lavenderSoft: '#ECE7FF',
  auroraPink: '#F0B6DF',
  pearl: '#F4F5F9',
  pureWhite: '#FFFFFF',
  primaryText: '#201C36',
  secondaryText: '#827992',
  success: '#27866A',
  successSoft: '#E8F5F0',
  warning: '#B46917',
  warningSoft: '#FDF4E7',
  danger: '#C43B4B',
  dangerSoft: '#FCECEF',
  borderLight: 'rgba(32, 28, 54, 0.08)',
  borderDark: 'rgba(197, 181, 255, 0.14)',
  midnightSurface: '#201936',
  midnightElevated: '#292045',
} as const;

export const RESOLVE_TYPOGRAPHY = {
  fontFamily: {
    en: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    ta: "'Noto Sans Tamil', 'Plus Jakarta Sans', sans-serif",
    hi: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
    te: "'Noto Sans Telugu', 'Plus Jakarta Sans', sans-serif",
    kn: "'Noto Sans Kannada', 'Plus Jakarta Sans', sans-serif",
    ml: "'Noto Sans Malayalam', 'Plus Jakarta Sans', sans-serif",
    bn: "'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif",
    mr: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
    gu: "'Noto Sans Gujarati', 'Plus Jakarta Sans', sans-serif",
    pa: "'Noto Sans Gurmukhi', 'Plus Jakarta Sans', sans-serif",
    od: "'Noto Sans Oriya', 'Plus Jakarta Sans', sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },
  scale: {
    hero: 'clamp(2.25rem, 4.5vw, 3.75rem)',
    h1: 'clamp(1.75rem, 3vw, 2.5rem)',
    h2: 'clamp(1.375rem, 2.2vw, 1.875rem)',
    h3: '1.125rem',
    body: '1rem',
    bodyCompact: '0.9375rem',
    caption: '0.8125rem',
    micro: '0.75rem',
  },
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;

export const RESOLVE_RADII = {
  sm: '0.5rem', // 8px
  md: '0.75rem', // 12px
  lg: '1rem', // 16px
  xl: '1.25rem', // 20px
  '2xl': '1.5rem', // 24px
  full: '9999px',
} as const;

export const RESOLVE_SHADOWS = {
  subtle: '0 2px 12px rgba(23, 18, 38, 0.04)',
  card: '0 4px 24px rgba(23, 18, 38, 0.05)',
  elevated: '0 12px 36px rgba(23, 18, 38, 0.09)',
  auroraGlow: '0 0 64px rgba(104, 80, 197, 0.24)',
} as const;

export const RESOLVE_MOTION = {
  fast: 0.15,
  normal: 0.2,
  calm: 0.45,
  easeOut: [0.16, 1, 0.3, 1] as const,
} as const;

export const RESOLVE_BRAND = {
  wordmark: 'Resolve',
  productName: 'Resolve',
  tagline: 'Life, simplified.',
  heroHeadline: "Life is complicated. Solutions shouldn't be.",
  supportingText: 'One conversation. Less paperwork. More peace of mind.',
} as const;

export const AURORA_BLOOM_SPEC = {
  petalCount: 16,
  angleStepDegrees: 22.5,
  states: ['idle', 'listening', 'processing', 'speaking', 'completed'] as const,
} as const;

export type AuroraBloomState = (typeof AURORA_BLOOM_SPEC.states)[number];
export type AppLanguage = CentralizedAppLanguage;
