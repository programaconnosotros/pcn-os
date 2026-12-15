'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { FeedItem } from '@/lib/feed';

const LAST_SEEN_KEY = 'pcn:feed:last-seen';

/**
 * What the feed held the last time this browser opened it: the items newer than that are "new
 * since your last visit". The mark moves forward on every visit, but this visit keeps showing
 * what was new when it started. Nothing is new on a first visit.
 */
export function useNewSinceLastVisit(items: FeedItem[]) {
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  // Read once per mount, before this visit moves the mark (effects can run twice in dev).
  const read = useRef(false);

  useEffect(() => {
    if (read.current) return;
    read.current = true;
    try {
      setLastSeen(localStorage.getItem(LAST_SEEN_KEY));
    } catch {
      // Storage disabled: nothing is new.
    }
  }, []);

  useEffect(() => {
    const newest = items.reduce<string | null>(
      (max, item) => (max === null || item.sortKey > max ? item.sortKey : max),
      null,
    );
    if (!newest) return;
    try {
      const stored = localStorage.getItem(LAST_SEEN_KEY);
      if (!stored || newest > stored) localStorage.setItem(LAST_SEEN_KEY, newest);
    } catch {
      // Private mode or storage disabled: the feed just doesn't remember.
    }
  }, [items]);

  if (!lastSeen) return new Set<string>();
  return new Set(items.filter((item) => item.sortKey > lastSeen).map((item) => item.id));
}

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

// Enter on a focused link or button is that control's own, not the cursor's.
const onControl = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('a, button, [role="button"], [role="tab"]');

/**
 * Vim-style reading: `j` and `k` move a cursor over the feed's items (`[data-feed-item]` inside
 * `container`), `enter` opens the one under it and `esc` lets it go.
 */
export function useFeedCursor(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let current: HTMLElement | null = null;

    const select = (next: HTMLElement | null) => {
      current?.removeAttribute('data-cursor');
      current = next;
      if (!next) return;
      next.setAttribute('data-cursor', '');
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      next.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const root = container.current;
      if (!root) return;
      const rows = [...root.querySelectorAll<HTMLElement>('[data-feed-item]')];
      if (rows.length === 0) return;
      // The row may have left the feed (a filter, a live refresh) since it was picked.
      const index = current && root.contains(current) ? rows.indexOf(current) : -1;

      if (event.key === 'j' || event.key === 'k') {
        event.preventDefault();
        const step = event.key === 'j' ? 1 : -1;
        const next = index === -1 ? (step === 1 ? 0 : rows.length - 1) : index + step;
        select(rows[Math.max(0, Math.min(rows.length - 1, next))]);
      } else if (event.key === 'Enter' && index !== -1 && !onControl(event.target)) {
        event.preventDefault();
        current?.querySelector<HTMLAnchorElement>('a[href]')?.click();
      } else if (event.key === 'Escape' && current) {
        select(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      current?.removeAttribute('data-cursor');
    };
  }, [container]);
}
