'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isEmbedded } from '@/components/os/os-env';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { prepareEntrance, SETTLE_MS } from './terminal-entrance';
import { useWrappedVideo, WrappedExportMenu } from './wrapped-export-menu';
import { compactBelow, WrappedScreenBody } from './wrapped-screens';

/** How long each screen stays, once it is in, before the story moves on by itself. */
export const SCREEN_MS = 8000;

/** Share of the width, from the left, where a tap goes back instead of forward. */
const BACK_ZONE = 0.3;

/** A press longer than this is a hold (it only pauses); a shorter one is a tap and navigates. */
const HOLD_MS = 300;

/** The most a single frame adds to the clock, so a tab that slept doesn't skip the screen. */
const MAX_FRAME_MS = 100;

const isControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest('a, button, [data-wrapped-export]') !== null;

/** Whether `target` is inside the export menu, open: its rows, not the icon that opens it. */
const isInExportMenu = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[data-wrapped-export] [role="menu"]') !== null;

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The last page of the site before this one in this tab, or in this window of PCN OS, or null
 * when there is none to return to; `pathname` is the path of this page. Asked to the Navigation
 * API, whose entries are only the ones of this tab or window and this origin: `history.length`
 * also counts the pages of other sites, the blank page a tab starts with and what the other
 * windows of PCN OS did. It looks back from the current entry for the first one of another path:
 * the entries of this same page, with another #fragment or another ?query, are skipped, and one
 * without an address counts as another page. Null too in a browser without the API.
 */
const sitePageBefore = (pathname: string): NavigationHistoryEntry | null => {
  if (!('navigation' in window)) return null;
  const current = window.navigation.currentEntry;
  if (current === null) return null;
  const entries = window.navigation.entries();
  for (let index = current.index - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry && (!entry.url || new URL(entry.url).pathname !== pathname)) return entry;
  }
  return null;
};

/**
 * The frame every screen of the wrapped shares: the progress bar, the command line with its
 * way home, the date note, the navigation and the entrance. Each screen comes in like the
 * output of a terminal (terminal-entrance.ts); once it is in, the segment of the current screen
 * fills during SCREEN_MS and then the story moves on by itself; on the last screen it fills and
 * stays. A tap or click (right 70% forward, left 30% back) and the arrow keys navigate, and the
 * new screen starts from zero; with the focus inside the open export menu the arrows do nothing.
 * Holding the pointer down pauses, the space bar pauses and resumes, and a hidden tab pauses
 * too: the entrance and the time of the screen alike, since both run on the same clock. Each screen
 * is drawn by WrappedScreenBody and remounted when it comes in, so its entrance plays again.
 *
 * `cerrar();` returns to the page the wrapped was opened from when that is a page of the site in this
 * tab or this window of PCN OS (sitePageBefore), and is the plain link home otherwise: opened
 * straight from its link, coming from another site, or in a browser without the Navigation API.
 * That page is the last one of another path: a #fragment or a ?query added to the address of the
 * wrapped is not a page to return to. On the full screen page it goes back in the history to that
 * page, with the Navigation API. Inside a window of PCN OS it does not go back: the history of the
 * tab is a single one, shared by every window, and going back in it also undoes what the other
 * windows did since; the window goes on to the address of that page instead. Nothing is kept
 * about a `cerrar();` already asked for: once the browser is at the address of another page, this one
 * is only waiting to be taken off the screen, and a click then does nothing. On the full screen
 * page Escape goes home, once, and `cerrar();` after it is the link home too; inside a window of PCN
 * OS Escape does nothing.
 *
 * With `exportYear` (only an admin gets it) the command line also has the menu that downloads
 * the screen as an image or as a video; while it is open the story is paused. A video being
 * made goes on with the menu closed and the story moving, until it is downloaded.
 */
export function WrappedStory({
  screens,
  exportYear,
}: {
  screens: WrappedScreen[];
  exportYear?: number;
}) {
  const [index, setIndex] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const [exportOpen, setExportOpen] = useState(false);
  // Kept here, over the screens: the menu is mounted again with each one, the video is not.
  const video = useWrappedVideo(exportYear, exportOpen, index + 1);
  const last = screens.length - 1;

  // What pauses the clock. Refs, not state: the frame loop reads them and nothing re-renders.
  const held = useRef(false);
  const stopped = useRef(false);
  const exporting = useRef(false);
  const leaving = useRef(false);
  const pressedAt = useRef(0);
  const wasHold = useRef(false);
  const fill = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);

  const show = useCallback(
    (next: (_current: number) => number) => {
      stopped.current = false;
      setIndex((current) => Math.min(last, Math.max(0, next(current))));
    },
    [last],
  );
  const openExport = useCallback((open: boolean) => {
    exporting.current = open;
    setExportOpen(open);
  }, []);
  const go = useCallback((step: 1 | -1) => show((current) => current + step), [show]);

  // The clock of the current screen: first its entrance, then its time. It restarts whenever
  // the screen changes. In a layout effect, so the pieces are hidden before the first paint.
  useLayoutEffect(() => {
    if (!stage.current || !overlay.current) return;
    const entrance = prepareEntrance(stage.current, overlay.current, prefersReducedMotion());
    stage.current.setAttribute('data-entering', '');
    const startsAt = entrance.total + SETTLE_MS;
    let elapsed = 0;
    let previous: number | null = null;
    let frame = 0;
    entrance.seek(0);
    const tick = (now: number) => {
      const paused =
        held.current ||
        stopped.current ||
        exporting.current ||
        document.visibilityState === 'hidden';
      if (previous !== null && !paused) elapsed += Math.min(now - previous, MAX_FRAME_MS);
      previous = now;
      entrance.seek(elapsed);
      const ratio = Math.min(1, Math.max(0, elapsed - startsAt) / SCREEN_MS);
      if (fill.current) fill.current.style.transform = `scaleX(${ratio})`;
      if (ratio < 1) frame = requestAnimationFrame(tick);
      else if (index < last) setIndex(index + 1);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      entrance.finish();
    };
  }, [index, last]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Escape') {
        // A key held down repeats the keydown. Only the press itself counts: closing the menu is
        // not followed by leaving, and home is not asked for again and again.
        if (event.repeat) return;
        // Someone else took the key already. A dialog that closes with no exit animation is
        // gone from the page by the time the key gets here, so looking for it is not enough.
        if (event.defaultPrevented) return;
        if (exporting.current) openExport(false);
        // Esc inside a dialog or a dropdown closes that, and inside a window of PCN OS the
        // window has its own button: only the full screen page is left with it, for home.
        else if (isEmbedded() || document.querySelector('[role="dialog"],[role="listbox"]')) return;
        // Home is asked for once, however many times the key is pressed while it loads.
        else if (leaving.current) return;
        else {
          leaving.current = true;
          router.push('/');
        }
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        // With the focus inside the open export menu the arrows are not the story's: the
        // screen stays, and so does the focus.
        if (!isInExportMenu(event.target)) go(event.key === 'ArrowRight' ? 1 : -1);
      }
      // On the link or the button the space bar keeps doing what it does there.
      else if (event.key === ' ' && !isControl(event.target)) {
        // Holding the bar down repeats the keydown: only the first press toggles the pause.
        if (!event.repeat) stopped.current = !stopped.current;
      } else return;
      // Also keeps the page from scrolling, and VimNavigation (h/l) works through here.
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go, openExport, router]);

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

  // `cerrar();`, both of them. A plain click, with another page of the site before this one in the
  // tab or in the window of PCN OS, returns to it instead of following the link. In this order:
  const onHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // A click that opens the link somewhere else is the link's.
    if (event.button !== 0) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Escape asked for home already: the link goes there too. Only read here, never written.
    if (leaving.current) return;
    // The browser is at the address of another page already: the way out is on its way and this
    // page is only waiting to be taken off the screen, on the full screen page and inside a
    // window alike. Before looking for the page before, which by now is another one or none: a
    // second click neither returns again nor follows the link home.
    if (window.location.pathname !== pathname) {
      event.preventDefault();
      return;
    }
    const before = sitePageBefore(pathname);
    if (!before) return;
    // A window of PCN OS does not go back. The history of the tab is a single one, shared by
    // every window: going back to this window's page also takes back the windows that moved
    // since. It goes on to the address of that page, a fixed place like home; without an
    // address to go to, the link is followed.
    if (isEmbedded()) {
      if (!before.url) return;
      const { pathname: path, search, hash } = new URL(before.url);
      event.preventDefault();
      router.push(`${path}${search}${hash}`);
      return;
    }
    // The full screen page goes back in the history to that entry, through the Navigation API,
    // over the entries of this same page in between. Nothing to remember: asked for again before
    // the browser is there, it is the same way back.
    event.preventDefault();
    const { committed, finished } = window.navigation.traverseTo(before.key);
    // A way back that fails rejects both: each is heard, so none is left unhandled.
    void committed?.catch(() => {});
    void finished?.catch(() => {});
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    // The link home and the button of the last screen do their own thing.
    if (isControl(event.target)) return;
    // With the export menu open, a tap outside it only closes it.
    if (exportOpen) {
      openExport(false);
      return;
    }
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
      {/* The canvas the variants of the wrapped measure (globals.css): the size of the window,
          except in one under the least size of its design, where it keeps that size and is
          scaled down to the window. */}
      <div className="wrapped-canvas">
        {/* A screen that doesn't fit a short phone tightens up, but only below the command line:
            the progress bar, the command and the bottom edge stay where they are on every screen.
            The large design in a low window (`short:`) gives up air around every screen alike. */}
        <div
          data-compact={compactBelow(screen)}
          className="mx-auto flex h-full max-w-[1200px] flex-col gap-4 px-6 pt-5 pb-8 wide:gap-5 wide:pt-9 wide:pb-12 snug:px-10 short:gap-2 short:pt-4 short:pb-5 full:px-[88px]"
        >
          <div
            role="progressbar"
            aria-label="Progreso del resumen anual"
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
                {/* Remounted with the screen, so the fill of the one that was current starts
                    clean. */}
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

          {/* Remounted with the screen: the entrance rewrites the text of these nodes itself. */}
          <div
            key={index}
            ref={stage}
            className="wrapped-stage flex min-h-0 grow flex-col gap-4 wide:gap-5 short:gap-2 compact:gap-1.5"
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-4 text-[14px] text-[#8a8a8a]">
                <div>
                  {screen.command && (
                    <>
                      <span className="text-pcnGreen">~/pcn $</span>{' '}
                      <span data-wrapped-command>{`wrapped --${screen.command}`}</span>
                      {/* No line height of its own: the glyph may come from another font, and the
                          row must not grow while it is there. */}
                      <span data-wrapped-cursor aria-hidden className="leading-[0] text-pcnGreen" />
                    </>
                  )}
                </div>
                {exportYear === undefined ? (
                  <Link href="/" onClick={onHomeClick} className="text-[12px] hover:text-pcnGreen">
                    cerrar();
                  </Link>
                ) : (
                  <div className="flex items-baseline gap-3">
                    {/* Centred on the text of the link, which keeps giving the row its
                        baseline. */}
                    <div className="flex self-center">
                      <WrappedExportMenu
                        year={exportYear}
                        position={index + 1}
                        kind={screen.kind}
                        open={exportOpen}
                        onOpenChange={openExport}
                        video={video}
                      />
                    </div>
                    <Link
                      href="/"
                      onClick={onHomeClick}
                      className="text-[12px] hover:text-pcnGreen"
                    >
                      cerrar();
                    </Link>
                  </div>
                )}
              </div>
              {screen.note && (
                <div data-wrapped-note className="text-[12px] text-[#8a8a8a]">
                  {screen.note}
                </div>
              )}
            </div>

            <div data-wrapped-body className="wrapped-screen flex min-h-0 grow flex-col">
              <WrappedScreenBody screen={screen} onRestart={() => show(() => 0)} />
            </div>
          </div>
        </div>

        <ChevronLeft
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-5 hidden size-4 -translate-y-1/2 text-[#8a8a8a] wide:block"
        />
        <ChevronRight
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-5 hidden size-4 -translate-y-1/2 text-[#8a8a8a] wide:block"
        />
      </div>

      {/* Where the entrance draws the green line that unveils each chart. Out of the canvas:
          the entrance places the line by what is on screen. */}
      <div ref={overlay} aria-hidden className="pointer-events-none absolute inset-0" />
    </div>
  );
}
