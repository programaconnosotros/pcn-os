'use client';

import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { WrappedScreenBody } from './wrapped-screens';

/** Share of the width, from the left, where a tap goes back instead of forward. */
const BACK_ZONE = 0.3;

/**
 * The frame every screen of the wrapped shares: the progress bar, the command line with its
 * way home, the date note, and the navigation (tap or click, arrow keys). Each screen is drawn
 * by WrappedScreenBody and remounted when it comes in, so its entrance animation plays again.
 */
export function WrappedStory({ screens }: { screens: WrappedScreen[] }) {
  const [index, setIndex] = useState(0);
  const last = screens.length - 1;

  const go = useCallback(
    (step: 1 | -1) => setIndex((current) => Math.min(last, Math.max(0, current + step))),
    [last],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
      else return;
      // Also keeps the page from scrolling sideways, and VimNavigation (h/l) works through here.
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    // The link home and the button of the last screen do their own thing.
    if ((event.target as HTMLElement).closest('a, button')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    go(event.clientX - rect.left < rect.width * BACK_ZONE ? -1 : 1);
  };

  const screen = screens[index];

  return (
    <div
      onClick={onClick}
      className="fixed inset-0 overflow-hidden bg-black font-mono leading-[normal] text-[#e5e5e5] select-none [font-variant-ligatures:none]"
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
              className={cn('h-1 flex-1', position <= index ? 'bg-pcnGreen' : 'bg-[#333333]')}
            />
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
          <WrappedScreenBody screen={screen} onRestart={() => setIndex(0)} />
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
