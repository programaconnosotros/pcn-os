'use client';

import { useLayoutEffect, useRef } from 'react';

/** How long the main figure of a screen takes to count: the first 60% of the 1100 ms entrance. */
export const COUNT_MS = 660;

const easeOutCubic = (progress: number) => 1 - (1 - progress) ** 3;

/**
 * Counts from 0 up to `value` when it mounts, writing each frame straight into the node. The
 * home counts in CSS (an animated integer property printed through `counter()`), which Safari
 * doesn't repaint while it animates: the figure sits at 0 and jumps to the end. Here it always
 * runs, also with reduced motion: the figures growing are the point of the wrapped. The server
 * HTML and screen readers get the final number.
 */
export const WrappedCount = ({ value }: { value: number }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    let startedAt: number | null = null;
    node.textContent = '0';
    const tick = (now: number) => {
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / COUNT_MS);
      node.textContent = String(Math.round(value * easeOutCubic(progress)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = String(value);
    };
  }, [value]);

  return (
    <span className="tabular-nums">
      <span ref={ref} aria-hidden data-wrapped-count>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
};
