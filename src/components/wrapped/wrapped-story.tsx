'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { WrappedScreenBody } from './wrapped-screens';

/** How long each screen stays before the story moves on by itself. */
export const SCREEN_MS = 8000;

/** Share of the width, from the left, where a tap goes back instead of forward. */
const BACK_ZONE = 0.3;

/** A press longer than this is a hold (it only pauses); a shorter one is a tap and navigates. */
const HOLD_MS = 300;

/** The most a single frame adds to the clock, so a tab that slept doesn't skip the screen. */
const MAX_FRAME_MS = 100;

const isControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest('a, button') !== null;

/**
 * The frame every screen of the wrapped shares: the progress bar, the command line with its
 * way home, the date note, and the navigation. The segment of the current screen fills during
 * SCREEN_MS and then the story moves on by itself; on the last screen it fills and stays. A tap
 * or click (right 70% forward, left 30% back) and the arrow keys navigate, and the new screen
 * starts its time from zero. Holding the pointer down pauses, the space bar pauses and resumes,
 * and a hidden tab pauses too. Each screen is drawn by WrappedScreenBody and remounted when it
 * comes in, so its entrance animation plays again.
 */
export function WrappedStory({ screens }: { screens: WrappedScreen[] }) {
  const [index, setIndex] = useState(0);
  const last = screens.length - 1;

  // What pauses the clock. Refs, not state: the frame loop reads them and nothing re-renders.
  const held = useRef(false);
  const stopped = useRef(false);
  const pressedAt = useRef(0);
  const wasHold = useRef(false);
  const fill = useRef<HTMLDivElement>(null);

  const show = useCallback(
    (next: (_current: number) => number) => {
      stopped.current = false;
      setIndex((current) => Math.min(last, Math.max(0, next(current))));
    },
    [last],
  );
  const go = useCallback((step: 1 | -1) => show((current) => current + step), [show]);

  // The clock of the current screen: it restarts whenever the screen changes.
  useEffect(() => {
    let elapsed = 0;
    let previous: number | null = null;
    let frame = 0;
    const tick = (now: number) => {
      const paused = held.current || stopped.current || document.visibilityState === 'hidden';
      if (previous !== null && !paused) elapsed += Math.min(now - previous, MAX_FRAME_MS);
      previous = now;
      const ratio = Math.min(1, elapsed / SCREEN_MS);
      if (fill.current) fill.current.style.transform = `scaleX(${ratio})`;
      if (ratio < 1) frame = requestAnimationFrame(tick);
      else if (index < last) setIndex(index + 1);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [index, last]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
      // On the link or the button the space bar keeps doing what it does there.
      else if (event.key === ' ' && !isControl(event.target)) stopped.current = !stopped.current;
      else return;
      // Also keeps the page from scrolling, and VimNavigation (h/l) works through here.
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isControl(event.target)) return;
    held.current = true;
    wasHold.current = false;
    pressedAt.current = event.timeStamp;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!held.current) return;
    held.current = false;
    wasHold.current = event.timeStamp - pressedAt.current >= HOLD_MS;
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    // The link home and the button of the last screen do their own thing.
    if (isControl(event.target)) return;
    // Letting go after a hold only resumes.
    if (wasHold.current) {
      wasHold.current = false;
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    go(event.clientX - rect.left < rect.width * BACK_ZONE ? -1 : 1);
  };

  const screen = screens[index];

  return (
    <div
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerUp}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed inset-0 touch-manipulation overflow-hidden bg-black font-mono leading-[normal] text-[#e5e5e5] select-none [-webkit-touch-callout:none] [font-variant-ligatures:none]"
    >
      <div className="mx-auto flex h-dvh max-w-[1200px] flex-col gap-4 px-6 pt-5 pb-8 lg:gap-5 lg:px-[88px] lg:pt-9 lg:pb-12">
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={screens.length}
          aria-valuenow={index + 1}
          className="flex gap-1"
        >
          {screens.map((_, position) => (
            <div
              key={position}
              data-active={position <= index ? '' : undefined}
              className="h-1 flex-1 overflow-hidden bg-[#333333]"
            >
              {/* Remounted with the screen, so the fill of the one that was current starts clean. */}
              <div
                key={index}
                ref={position === index ? fill : undefined}
                data-fill
                className="h-full origin-left bg-pcnGreen"
                style={{ transform: `scaleX(${position < index ? 1 : 0})` }}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-4 text-[14px] text-[#8a8a8a]">
            <div>
              {screen.command && (
                <>
                  <span className="text-pcnGreen">~/pcn $</span> wrapped --{screen.command}
                </>
              )}
            </div>
            <Link href="/" className="text-[12px] hover:text-pcnGreen">
              cd ~
            </Link>
          </div>
          {screen.note && <div className="text-[12px] text-[#8a8a8a]">{screen.note}</div>}
        </div>

        <div key={index} className="wrapped-screen wrapped-enter flex min-h-0 grow flex-col">
          <WrappedScreenBody screen={screen} onRestart={() => show(() => 0)} />
        </div>
      </div>

      <ChevronLeft
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-5 hidden size-4 -translate-y-1/2 text-[#8a8a8a] lg:block"
      />
      <ChevronRight
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-5 hidden size-4 -translate-y-1/2 text-[#8a8a8a] lg:block"
      />
    </div>
  );
}
