'use client';

import { motion, useReducedMotion } from 'motion/react';

import { cn } from '@/lib/utils';

type Props = {
  /** `success` draws a check; `waiting` a clock whose hand keeps turning. */
  variant?: 'success' | 'waiting';
  className?: string;
};

// Waits for the dialog's CRT boot (0.45s) before drawing, so the mark animates on a lit panel.
const START = 0.4;
const EASE = [0.65, 0, 0.35, 1] as const;

/**
 * Animated status badge for confirmation dialogs: a square terminal tile with lit corner
 * brackets, an orbit that keeps turning, and a ring + glyph that draw themselves in, followed by
 * a single ping. Falls back to the finished drawing when the user prefers reduced motion.
 */
export function StatusMark({ variant = 'success', className }: Props) {
  const reduce = useReducedMotion();
  const draw = (delay: number, duration = 0.5) =>
    reduce
      ? { initial: false as const }
      : {
          initial: { pathLength: 0, opacity: 0 },
          animate: { pathLength: 1, opacity: 1 },
          transition: { delay: START + delay, duration, ease: EASE },
        };

  return (
    <motion.div
      aria-hidden
      className={cn('relative mx-auto size-20 text-pcnGreen', className)}
      initial={reduce ? false : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: START - 0.1, type: 'spring', stiffness: 260, damping: 18 }}
    >
      {/* Tile: faint fill, hairline border and four lit corner brackets. */}
      <div className="absolute inset-0 rounded-sm border border-pcnGreen-200 bg-pcnGreen-50 shadow-[inset_0_0_24px_-8px_rgba(4,244,190,0.45)]" />
      {(
        [
          'left-0 top-0 border-l-2 border-t-2',
          'right-0 top-0 border-r-2 border-t-2',
          'bottom-0 left-0 border-b-2 border-l-2',
          'bottom-0 right-0 border-b-2 border-r-2',
        ] as const
      ).map((corner) => (
        <span key={corner} className={cn('absolute size-2.5 border-pcnGreen', corner)} />
      ))}

      {/* One-shot ping once the glyph lands. */}
      {!reduce && (
        <motion.span
          className="absolute inset-3 rounded-full border border-pcnGreen"
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: [0, 0.7, 0], scale: [1, 1, 1.7] }}
          transition={{ delay: START + 0.95, duration: 0.9, ease: 'easeOut', times: [0, 0.1, 1] }}
        />
      )}

      <svg
        viewBox="0 0 80 80"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="absolute inset-0 size-full drop-shadow-[0_0_6px_rgba(4,244,190,0.75)]"
      >
        {/* Orbit: a dashed ring that keeps turning, like a process still running. */}
        <motion.circle
          cx="40"
          cy="40"
          r="31"
          strokeWidth="1"
          strokeDasharray="2 5"
          className="text-pcnGreen-400"
          animate={reduce ? undefined : { rotate: 360 }}
          transition={{ duration: 18, ease: 'linear', repeat: Infinity }}
        />
        <motion.circle
          cx="40"
          cy="40"
          r="22"
          strokeWidth="2.5"
          style={{ rotate: -90 }}
          {...draw(0, 0.55)}
        />
        {variant === 'success' ? (
          <motion.path d="M30.5 40.5 L37.5 47.5 L50 33.5" strokeWidth="3" {...draw(0.45, 0.4)} />
        ) : (
          <>
            <motion.path d="M40 40 L40 29" strokeWidth="3" {...draw(0.45, 0.3)} />
            <motion.path
              d="M40 40 L47 44"
              strokeWidth="3"
              // The hand pivots on its first point, the top-left of its box.
              style={{ originX: 0, originY: 0 }}
              {...draw(0.6, 0.3)}
              {...(!reduce && {
                animate: { pathLength: 1, opacity: 1, rotate: 360 },
                transition: {
                  pathLength: { delay: START + 0.6, duration: 0.3, ease: EASE },
                  opacity: { delay: START + 0.6, duration: 0.3 },
                  rotate: { delay: START + 1, duration: 6, ease: 'linear', repeat: Infinity },
                },
              })}
            />
          </>
        )}
      </svg>
    </motion.div>
  );
}
