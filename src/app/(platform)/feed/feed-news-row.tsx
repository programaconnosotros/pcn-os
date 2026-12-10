'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ruledCellClassName } from '@/components/ui/ruled-grid';
import type { FeedItem } from '@/lib/feed';
import { Markdown } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import { HideFeedItemButton } from './hide-feed-item-button';

const hostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/**
 * A news item: its markdown body rendered (lists, links, code), folded to a few lines with a
 * `[ver más]` that unfolds it in place. Not a link as a whole, so the body's own links work.
 */
export function FeedNewsRow({
  item,
  kind,
  canHide,
}: {
  item: FeedItem;
  kind: { tag: string; className: string };
  canHide: boolean;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = bodyRef.current;
    if (!element || expanded) return;
    const check = () => setOverflowing(element.scrollHeight > element.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, item.markdown]);

  return (
    <article
      id={item.id}
      className={cn(ruledCellClassName, 'relative flex scroll-mt-24 flex-col gap-1.5 p-3')}
    >
      <span
        className={cn(
          'flex items-center gap-2 font-mono text-[11px] text-muted-foreground',
          canHide && 'pr-20',
        )}
      >
        <span className={cn('border px-1 leading-4', kind.className)}>{item.tag ?? kind.tag}</span>
        {item.meta && <span className="min-w-0 truncate">{item.meta}</span>}
      </span>

      <h3 className="font-mono text-sm leading-snug font-semibold tracking-tight text-foreground">
        {item.title}
      </h3>

      <div
        ref={bodyRef}
        className={cn(
          'relative',
          !expanded && 'max-h-40 overflow-hidden',
          !expanded && overflowing && 'mask-b-from-60% mask-b-to-100%',
        )}
      >
        <Markdown
          content={item.markdown ?? ''}
          className="flex flex-col gap-2 text-xs leading-relaxed text-foreground/80"
        />
      </div>

      <span className="flex flex-wrap items-center gap-3">
        {(overflowing || expanded) && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
            className="font-mono text-[11px] text-pcnGreen-600 transition-colors hover:text-pcnGreen"
          >
            {expanded ? '[ver menos]' : '[ver más]'}
          </button>
        )}
        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1 border border-pcnGreen-200 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-pcnGreen-500 hover:text-pcnGreen"
          >
            fuente: {hostname(item.url)} <ArrowUpRight className="size-3" />
          </a>
        )}
      </span>

      {canHide && <HideFeedItemButton item={item} className="absolute top-3 right-3" />}
    </article>
  );
}
