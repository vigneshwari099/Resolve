import React, { useId } from 'react';
import { RESOLVE_BRAND } from '@/src/theme/tokens';

/**
 * Canonical Resolve brand lockup variants (Phase 2C.3 Governance):
 * - 'primary'   : Approved purple logo + bold "Resolve" wordmark + "Life, simplified."
 *                 directly beneath the wordmark (horizontal or stacked orientation).
 *                 Used on authentication, language onboarding, and splash screens.
 * - 'compact'   : Approved purple logo (28–36px) + "Resolve" wordmark (with optional
 *                 tagline when sufficient space is available).
 *                 Used in navigation headers and workspace sidebars.
 * - 'icon-only' : Canonical rounded-square purple double-check emblem without text,
 *                 used for favicon, PWA icon, collapsed navigation, and loading icons.
 */
export type BrandLogoVariant = 'primary' | 'compact' | 'icon-only';
export type BrandLogoOrientation = 'horizontal' | 'stacked';
export type BrandLogoTheme = 'auto' | 'light' | 'midnight';
export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface BrandLogoProps {
  /** Purpose-built visual lockup variant */
  variant?: BrandLogoVariant;
  /** Orientation for 'primary' variant ('horizontal' | 'stacked') */
  orientation?: BrandLogoOrientation;
  /** Surface theme: auto follows active light/dark mode, light forces dark ink, midnight forces white ink */
  theme?: BrandLogoTheme;
  /** Responsive size token tuned per variant */
  size?: BrandLogoSize;
  /** Optional tagline toggle for 'compact' variant (default false) */
  showTagline?: boolean;
  /** Optional localized or custom tagline override (defaults to "Life, simplified.") */
  taglineText?: string;
  /** Additional wrapper classes */
  className?: string;
  /** Accessible label for icon-only or landmark contexts */
  ariaLabel?: string;
}

interface VariantSizeSpec {
  iconPx: number;
  wordmarkClass: string;
  taglineClass: string;
  gapClass: string;
  taglineSpacingClass: string;
}

const COMPACT_SIZES: Record<BrandLogoSize, VariantSizeSpec> = {
  xs: {
    iconPx: 28,
    wordmarkClass: 'text-[1rem]',
    taglineClass: 'text-[10.5px]',
    gapClass: 'gap-2',
    taglineSpacingClass: 'mt-0.5',
  },
  sm: {
    iconPx: 30,
    wordmarkClass: 'text-[1.0625rem]',
    taglineClass: 'text-[11px]',
    gapClass: 'gap-2.5',
    taglineSpacingClass: 'mt-0.5',
  },
  md: {
    iconPx: 34,
    wordmarkClass: 'text-[1.1875rem]',
    taglineClass: 'text-[11.5px]',
    gapClass: 'gap-2.5',
    taglineSpacingClass: 'mt-0.5',
  },
  lg: {
    iconPx: 36,
    wordmarkClass: 'text-[1.3125rem]',
    taglineClass: 'text-xs',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-0.5',
  },
  xl: {
    iconPx: 36,
    wordmarkClass: 'text-[1.375rem]',
    taglineClass: 'text-xs',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-1',
  },
};

const PRIMARY_HORIZONTAL_SIZES: Record<BrandLogoSize, VariantSizeSpec> = {
  xs: {
    iconPx: 40,
    wordmarkClass: 'text-[1.3125rem]',
    taglineClass: 'text-[11.5px]',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-1',
  },
  sm: {
    iconPx: 44,
    wordmarkClass: 'text-[1.4375rem]',
    taglineClass: 'text-xs',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-1',
  },
  md: {
    iconPx: 52,
    wordmarkClass: 'text-[1.6875rem]',
    taglineClass: 'text-[13px]',
    gapClass: 'gap-3.5',
    taglineSpacingClass: 'mt-1',
  },
  lg: {
    iconPx: 60,
    wordmarkClass: 'text-[1.9375rem]',
    taglineClass: 'text-sm',
    gapClass: 'gap-4',
    taglineSpacingClass: 'mt-1.5',
  },
  xl: {
    iconPx: 64,
    wordmarkClass: 'text-[2.125rem]',
    taglineClass: 'text-[15px]',
    gapClass: 'gap-4',
    taglineSpacingClass: 'mt-1.5',
  },
};

const PRIMARY_STACKED_SIZES: Record<BrandLogoSize, VariantSizeSpec> = {
  xs: {
    iconPx: 56,
    wordmarkClass: 'text-[1.5rem]',
    taglineClass: 'text-xs',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-1',
  },
  sm: {
    iconPx: 64,
    wordmarkClass: 'text-[1.6875rem]',
    taglineClass: 'text-[13px]',
    gapClass: 'gap-3',
    taglineSpacingClass: 'mt-1',
  },
  md: {
    iconPx: 72,
    wordmarkClass: 'text-[1.875rem]',
    taglineClass: 'text-sm',
    gapClass: 'gap-3.5',
    taglineSpacingClass: 'mt-1.5',
  },
  lg: {
    iconPx: 84,
    wordmarkClass: 'text-[2.125rem]',
    taglineClass: 'text-[15px]',
    gapClass: 'gap-4',
    taglineSpacingClass: 'mt-1.5',
  },
  xl: {
    iconPx: 92,
    wordmarkClass: 'text-[2.375rem]',
    taglineClass: 'text-base',
    gapClass: 'gap-4',
    taglineSpacingClass: 'mt-2',
  },
};

const ICON_ONLY_PX: Record<BrandLogoSize, number> = {
  xs: 24,
  sm: 32,
  md: 48,
  lg: 72,
  xl: 96,
};

export interface ResolveLogoMarkProps {
  size: number;
  className?: string;
  title?: string;
  decorative?: boolean;
}

/**
 * Canonical Resolve brand icon:
 * Rounded-square Iris Purple gradient tile with crisp pure white double-check symbol.
 * Single vector source of truth synchronized with public/brand/resolve-logo.svg.
 */
export const ResolveLogoMark: React.FC<ResolveLogoMarkProps> = ({
  size,
  className = '',
  title = RESOLVE_BRAND.productName,
  decorative = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `resolve-logo-bg-${uid}`;
  const rimId = `resolve-logo-rim-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={`shrink-0 select-none ${className}`}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      focusable="false"
    >
      {!decorative && <title>{title}</title>}
      <defs>
        <linearGradient id={bgId} x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7E66DF" />
          <stop offset="48%" stopColor="#6850C5" />
          <stop offset="100%" stopColor="#4C36A3" />
        </linearGradient>
        <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${bgId})`} />
      <rect
        x="3"
        y="3"
        width="506"
        height="506"
        rx="113"
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="4"
      />
      <g
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="38"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M 98 259 L 172 333 L 312 179" />
        <path d="M 256 315 L 274 333 L 414 179" />
      </g>
    </svg>
  );
};

/**
 * Centralized Resolve BrandLogo component supporting three purposeful variants:
 * 'primary' (horizontal or stacked) | 'compact' | 'icon-only' across Light and Midnight themes.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'compact',
  orientation = 'horizontal',
  theme = 'auto',
  size = 'md',
  showTagline = false,
  taglineText = RESOLVE_BRAND.tagline,
  className = '',
  ariaLabel,
}) => {
  const wordmarkColorClass =
    theme === 'midnight'
      ? 'text-white'
      : theme === 'light'
        ? 'text-[#171226]'
        : 'text-[#171226] dark:text-white';

  const taglineColorClass =
    theme === 'midnight'
      ? 'text-[#C5B5FF]/85'
      : theme === 'light'
        ? 'text-[#6C637E]'
        : 'text-[#6C637E] dark:text-[#C5B5FF]/85';

  const iconRingClass =
    theme === 'midnight'
      ? 'ring-1 ring-[#C5B5FF]/20'
      : theme === 'light'
        ? 'ring-1 ring-[#6850C5]/10'
        : 'ring-1 ring-[#6850C5]/10 dark:ring-[#C5B5FF]/20';

  if (variant === 'icon-only') {
    const iconPx = ICON_ONLY_PX[size];
    return (
      <span
        data-brand-variant="icon-only"
        data-icon-size={iconPx}
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        aria-label={ariaLabel ?? RESOLVE_BRAND.productName}
      >
        <ResolveLogoMark
          size={iconPx}
          title={ariaLabel ?? RESOLVE_BRAND.productName}
          className={`rounded-[22.6%] shadow-[0_8px_22px_rgba(104,80,197,0.28)] dark:shadow-[0_10px_28px_rgba(104,80,197,0.42)] ${iconRingClass}`}
        />
      </span>
    );
  }

  if (variant === 'primary') {
    const isStacked = orientation === 'stacked';
    const config = isStacked ? PRIMARY_STACKED_SIZES[size] : PRIMARY_HORIZONTAL_SIZES[size];
    return (
      <span
        data-brand-lockup="true"
        data-brand-variant="primary"
        data-brand-orientation={orientation}
        data-icon-size={config.iconPx}
        className={`inline-flex ${
          isStacked ? 'flex-col items-center text-center' : 'items-center text-left'
        } select-none ${config.gapClass} ${className}`}
        aria-label={ariaLabel}
      >
        <ResolveLogoMark
          size={config.iconPx}
          decorative
          className={`rounded-[22.6%] shadow-[0_10px_28px_rgba(104,80,197,0.28)] dark:shadow-[0_12px_32px_rgba(104,80,197,0.42)] ${iconRingClass}`}
        />
        <span className={`inline-flex flex-col ${isStacked ? 'items-center' : ''} leading-none`}>
          <span
            data-brand-wordmark="true"
            className={`font-bold tracking-[-0.032em] leading-none ${config.wordmarkClass} ${wordmarkColorClass}`}
            style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
          >
            {RESOLVE_BRAND.wordmark}
          </span>
          <span
            data-brand-tagline="true"
            className={`${config.taglineSpacingClass} font-medium tracking-[-0.005em] leading-snug ${config.taglineClass} ${taglineColorClass}`}
          >
            {taglineText}
          </span>
        </span>
      </span>
    );
  }

  // 'compact' — horizontal navigation bar presentation (28–36px icon, optional tagline)
  const config = COMPACT_SIZES[size];
  return (
    <span
      data-brand-lockup="true"
      data-brand-variant="compact"
      data-icon-size={config.iconPx}
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${config.gapClass} ${className}`}
      aria-label={ariaLabel}
    >
      <ResolveLogoMark
        size={config.iconPx}
        decorative
        className={`rounded-[22.6%] shadow-[0_4px_12px_rgba(104,80,197,0.24)] dark:shadow-[0_4px_16px_rgba(104,80,197,0.38)] ${iconRingClass}`}
      />
      <span className="inline-flex flex-col leading-none">
        <span
          data-brand-wordmark="true"
          className={`font-bold tracking-[-0.03em] leading-none ${config.wordmarkClass} ${wordmarkColorClass}`}
          style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}
        >
          {RESOLVE_BRAND.wordmark}
        </span>
        {showTagline && (
          <span
            data-brand-tagline="true"
            className={`${config.taglineSpacingClass} font-medium leading-tight ${config.taglineClass} ${taglineColorClass}`}
          >
            {taglineText}
          </span>
        )}
      </span>
    </span>
  );
};
