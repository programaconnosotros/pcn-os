'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useRealtime } from './use-realtime';

/** Bursts of messages (several people signing up at once) refresh once. */
const THROTTLE_MS = 1_000;

/**
 * Re-renders the page's server components when a live message arrives on these topics. A tab in
 * the background doesn't refresh: it remembers and refreshes once when it's shown again.
 */
export function useRealtimeRefresh(topics: string[]) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stale = useRef(false);

  useRealtime(topics, () => {
    if (document.visibilityState === 'hidden') {
      stale.current = true;
      return;
    }
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      router.refresh();
    }, THROTTLE_MS);
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !stale.current) return;
      stale.current = false;
      router.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [router]);
}

/** `useRealtimeRefresh` for server-rendered pages, e.g. an event's places left. Renders nothing. */
export function RealtimeRefresh({ topics }: { topics: string[] }) {
  useRealtimeRefresh(topics);
  return null;
}
