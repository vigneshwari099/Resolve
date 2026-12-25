import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { type AuroraBloomState } from '@/src/theme/tokens';
import { cn } from '@/src/lib/utils';

export interface AuroraBloomProps {
  /** Visual state of the Aurora Bloom intelligence emblem */
  state?: AuroraBloomState;
  /** Real-time normalized microphone amplitude (0 to 1) used in `listening` state */
  audioLevel?: number;
  /** Rendered square size in pixels */
  size?: number;
  /** Surface context for optical contrast tuning */
  surface?: 'light' | 'midnight';
  /** Manual reduced-motion override from user accessibility preferences */
  reducedMotion?: boolean;
  /** Accessible status label */
  ariaLabel?: string;
  className?: string;
}

const PETAL_COUNT = 16;
const ANGLE_STEP = 22.5; // 360 / 16

const PETALS = Array.from({ length: PETAL_COUNT }, (_, idx) => ({
  index: idx,
  angle: idx * ANGLE_STEP,
  isOuter: idx % 2 === 0,
  gradientSlot: idx % 3,
}));

const PARTICLES = [
  { cx: 48, cy: 86, r: 2.2, delay: 0.0 },
  { cx: 256, cy: 92, r: 2.4, delay: 0.6 },
  { cx: 266, cy: 194, r: 1.9, delay: 1.2 },
  { cx: 52, cy: 214, r: 2.3, delay: 1.8 },
  { cx: 146, cy: 32, r: 2.0, delay: 0.9 },
  { cx: 162, cy: 268, r: 2.1, delay: 1.5 },
  { cx: 222, cy: 46, r: 1.7, delay: 0.3 },
  { cx: 84, cy: 254, r: 1.8, delay: 2.1 },
];

const WAVE_BARS = [
  { x: 132, baseH: 10, maxH: 22, phase: 0 },
  { x: 141, baseH: 16, maxH: 34, phase: 0.14 },
  { x: 150, baseH: 22, maxH: 42, phase: 0.28 },
  { x: 159, baseH: 16, maxH: 34, phase: 0.42 },
  { x: 168, baseH: 10, maxH: 22, phase: 0.56 },
];

/**
 * AuroraBloom — Signature AI Visual for RESOLVE AI
 *
 * 16 overlapping translucent elliptical petals arranged radially at 22.5° intervals,
 * layered with lavender, iris purple, and soft pink gradients, subtle ambient particles,
 * a central rhythmic audio waveform, and a completed checkmark state.
 */
export const AuroraBloom: React.FC<AuroraBloomProps> = ({
  state = 'idle',
  audioLevel = 0.35,
  size = 240,
  surface = 'light',
  reducedMotion = false,
  ariaLabel,
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const osReducedMotion = useReducedMotion();
  const isReduced = Boolean(reducedMotion || osReducedMotion);

  const clampedAudio = Math.max(0, Math.min(1, audioLevel));
  const isCompleted = state === 'completed';
  const isProcessing = state === 'processing';
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';

  const label =
    ariaLabel ||
    `Aurora Bloom AI indicator, currently ${state}`;

  // Dynamic petal expansion driven by real audio amplitude during listening
  const listeningScale = 1 + clampedAudio * 0.22;

  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex items-center justify-center select-none shrink-0',
        className
      )}
    >
      <svg
        viewBox="0 0 300 300"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          {/* Ambient radial aura behind petals */}
          <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={isCompleted ? '#27866A' : '#6850C5'}
              stopOpacity={surface === 'midnight' ? 0.46 : 0.26}
            />
            <stop
              offset="52%"
              stopColor={isCompleted ? '#7BD6B8' : '#C5B5FF'}
              stopOpacity={surface === 'midnight' ? 0.24 : 0.16}
            />
            <stop offset="100%" stopColor="#F0B6DF" stopOpacity="0" />
          </radialGradient>

          {/* Petal Gradient 0: Lavender -> Iris Purple */}
          <linearGradient id={`${uid}-petal-0`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={isCompleted ? '#9EE6CE' : '#E2D8FF'} stopOpacity="0.88" />
            <stop offset="55%" stopColor={isCompleted ? '#3EA686' : '#8C74E4'} stopOpacity="0.62" />
            <stop offset="100%" stopColor={isCompleted ? '#27866A' : '#6850C5'} stopOpacity="0.22" />
          </linearGradient>

          {/* Petal Gradient 1: Soft Pink -> Lavender */}
          <linearGradient id={`${uid}-petal-1`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={isCompleted ? '#C5B5FF' : '#F6C6E8'} stopOpacity="0.86" />
            <stop offset="55%" stopColor={isCompleted ? '#56B89A' : '#C5B5FF'} stopOpacity="0.58" />
            <stop offset="100%" stopColor={isCompleted ? '#27866A' : '#6850C5'} stopOpacity="0.2" />
          </linearGradient>

          {/* Petal Gradient 2: Iris -> Soft Pink */}
          <linearGradient id={`${uid}-petal-2`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={isCompleted ? '#7BD6B8' : '#C5B5FF'} stopOpacity="0.84" />
            <stop offset="52%" stopColor={isCompleted ? '#27866A' : '#6850C5'} stopOpacity="0.6" />
            <stop offset="100%" stopColor={isCompleted ? '#1F6D56' : '#F0B6DF'} stopOpacity="0.24" />
          </linearGradient>

          {/* Central Medallion Core */}
          <radialGradient id={`${uid}-core`} cx="40%" cy="35%" r="65%">
            <stop
              offset="0%"
              stopColor={isCompleted ? '#2E9A7A' : surface === 'midnight' ? '#4C3A96' : '#7B63D6'}
            />
            <stop
              offset="100%"
              stopColor={isCompleted ? '#1E6B54' : '#171226'}
            />
          </radialGradient>

          {/* Soft glow filter for particles & core */}
          <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Soft ambient halo */}
        <motion.circle
          cx="150"
          cy="150"
          r="134"
          fill={`url(#${uid}-aura)`}
          animate={
            isReduced
              ? { scale: 1, opacity: 0.9 }
              : isListening
                ? { scale: 0.96 + clampedAudio * 0.16, opacity: 0.85 + clampedAudio * 0.15 }
                : isProcessing
                  ? { scale: [0.92, 1.04, 0.92], opacity: [0.72, 1, 0.72] }
                  : { scale: [0.96, 1.03, 0.96], opacity: [0.8, 0.95, 0.8] }
          }
          transition={
            isListening
              ? { duration: 0.14, ease: 'easeOut' }
              : { duration: isProcessing ? 2.2 : 4.2, repeat: Infinity, ease: 'easeInOut' }
          }
          style={{ transformOrigin: '150px 150px' }}
        />

        {/* Subtle glowing orbital particles */}
        <g filter={`url(#${uid}-glow)`}>
          {PARTICLES.map((p, idx) => (
            <motion.circle
              key={idx}
              cx={p.cx}
              cy={p.cy}
              r={p.r}
              fill={
                isCompleted
                  ? '#7BD6B8'
                  : idx % 2 === 0
                    ? '#C5B5FF'
                    : '#F0B6DF'
              }
              animate={
                isReduced
                  ? { opacity: 0.55 }
                  : {
                      opacity: [0.22, 0.85, 0.22],
                      scale: [0.85, 1.25, 0.85],
                    }
              }
              transition={{
                duration: isProcessing ? 1.8 : 3.4,
                delay: p.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{ transformOrigin: `${p.cx}px ${p.cy}px` }}
            />
          ))}
        </g>

        {/* 16 Overlapping Elliptical Petals at 22.5° Intervals */}
        <motion.g
          style={{ transformOrigin: '150px 150px' }}
          animate={
            isReduced
              ? { rotate: 0, scale: 1 }
              : isProcessing
                ? { rotate: 360, scale: [1, 0.86, 1] }
                : isListening
                  ? { rotate: 0, scale: listeningScale }
                  : isSpeaking
                    ? { rotate: [0, 6, 0, -6, 0], scale: [1, 1.04, 0.99, 1.03, 1] }
                    : isCompleted
                      ? { rotate: 0, scale: 1.04 }
                      : { rotate: [0, 3, 0, -3, 0], scale: [0.985, 1.025, 0.985] }
          }
          transition={
            isProcessing
              ? {
                  rotate: { duration: 11, repeat: Infinity, ease: 'linear' },
                  scale: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
                }
              : isListening
                ? { duration: 0.14, ease: 'easeOut' }
                : isCompleted
                  ? { duration: 0.55, ease: [0.16, 1, 0.3, 1] }
                  : {
                      duration: isSpeaking ? 3.2 : 5.4,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }
          }
        >
          {PETALS.map((petal) => {
            const ry = petal.isOuter ? 54 : 46;
            const rx = petal.isOuter ? 21 : 19;
            const cy = petal.isOuter ? 90 : 96;

            return (
              <g key={petal.index} transform={`rotate(${petal.angle} 150 150)`}>
                <motion.ellipse
                  cx="150"
                  cy={cy}
                  rx={rx}
                  ry={ry}
                  fill={`url(#${uid}-petal-${petal.gradientSlot})`}
                  stroke={
                    surface === 'midnight'
                      ? 'rgba(255, 255, 255, 0.24)'
                      : 'rgba(104, 80, 197, 0.18)'
                  }
                  strokeWidth="0.9"
                  animate={
                    isReduced
                      ? { cy, opacity: petal.isOuter ? 0.72 : 0.64 }
                      : isProcessing
                        ? {
                            cy: [cy, cy + 16, cy],
                            opacity: [0.55, 0.88, 0.55],
                          }
                        : isListening
                          ? {
                              cy: cy - clampedAudio * (petal.isOuter ? 12 : 8),
                              opacity: 0.65 + clampedAudio * 0.25,
                            }
                          : isSpeaking
                            ? {
                                cy: [cy, cy - 5, cy],
                                opacity: [0.62, 0.84, 0.62],
                              }
                            : {
                                cy: [cy, cy - 3.5, cy],
                                opacity: [
                                  petal.isOuter ? 0.68 : 0.58,
                                  petal.isOuter ? 0.84 : 0.74,
                                  petal.isOuter ? 0.68 : 0.58,
                                ],
                              }
                  }
                  transition={
                    isListening
                      ? { duration: 0.14, ease: 'easeOut' }
                      : {
                          duration: isProcessing ? 1.9 : isSpeaking ? 1.5 : 4.2,
                          delay: (petal.index % 8) * 0.12,
                          repeat: isCompleted ? 0 : Infinity,
                          ease: 'easeInOut',
                        }
                  }
                />
              </g>
            );
          })}
        </motion.g>

        {/* Central Luminous Core Ring */}
        <circle
          cx="150"
          cy="150"
          r="35"
          fill={`url(#${uid}-core)`}
          stroke={isCompleted ? 'rgba(158, 230, 206, 0.6)' : 'rgba(197, 181, 255, 0.52)'}
          strokeWidth="1.5"
        />

        {/* Central Audio Waveform OR Completed Checkmark */}
        {isCompleted ? (
          <g>
            <motion.path
              d="M136 150.5L145.8 160.2L165 140.5"
              stroke="#FFFFFF"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={isReduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            />
          </g>
        ) : (
          <g>
            {WAVE_BARS.map((bar, idx) => {
              const listeningH =
                bar.baseH + clampedAudio * (bar.maxH - bar.baseH) * (idx === 2 ? 1.15 : 0.95);

              if (isReduced) {
                const staticH = isListening ? listeningH : bar.baseH;
                return (
                  <rect
                    key={bar.x}
                    x={bar.x - 2}
                    y={150 - staticH / 2}
                    width="4"
                    height={staticH}
                    rx="2"
                    fill="#FFFFFF"
                    fillOpacity="0.92"
                  />
                );
              }

              if (isListening) {
                return (
                  <motion.rect
                    key={bar.x}
                    x={bar.x - 2}
                    width="4"
                    rx="2"
                    fill="#FFFFFF"
                    animate={{
                      height: listeningH,
                      y: 150 - listeningH / 2,
                      fillOpacity: 0.86 + clampedAudio * 0.14,
                    }}
                    transition={{ duration: 0.12, ease: 'easeOut' }}
                  />
                );
              }

              const heights = isSpeaking
                ? [bar.baseH * 0.7, bar.maxH, bar.baseH * 0.9, bar.maxH * 0.85, bar.baseH * 0.7]
                : isProcessing
                  ? [bar.baseH * 0.65, bar.maxH * 0.72, bar.baseH * 0.65]
                  : [bar.baseH * 0.82, bar.baseH * 1.15, bar.baseH * 0.82];

              const ys = heights.map((h) => 150 - h / 2);

              return (
                <motion.rect
                  key={bar.x}
                  x={bar.x - 2}
                  width="4"
                  rx="2"
                  fill="#FFFFFF"
                  fillOpacity="0.94"
                  animate={{ height: heights, y: ys }}
                  transition={{
                    duration: isSpeaking ? 0.88 : isProcessing ? 1.15 : 2.8,
                    delay: bar.phase,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
};
