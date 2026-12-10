'use client';

import Link from 'next/link';
import { ArrowUpRight, BookmarkPlus, BookOpenCheck, Clock, Eye, Play } from 'lucide-react';
import { ExpandableText } from '@/components/ui/expandable-text';
import { MarkToggle } from '@/components/ui/mark-toggle';
import { ruledCellClassName } from '@/components/ui/ruled-grid';
import type { FeedItem } from '@/lib/feed';
import { cn } from '@/lib/utils';
import { HideFeedItemButton } from './hide-feed-item-button';

const formatDuration = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

/** The marks a row can show, already resolved for this item by the feed. */
export interface FeedRowMarks {
  /** Watched (video) or read (article). */
  done: boolean;
  /** Ver después (video) or para leer (article). */
  later: boolean;
  toggleDone: () => void;
  toggleLater: () => void;
}

interface FeedMediaRowProps {
  item: FeedItem;
  kind: { tag: string; className: string };
  canHide: boolean;
  /** Only one video plays at a time across the feed. */
  playing: boolean;
  onPlay: () => void;
  marks?: FeedRowMarks;
}

const linkClassName =
  'flex shrink-0 items-center gap-1 border border-pcnGreen-200 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-pcnGreen-500 hover:text-pcnGreen';

/**
 * The rich rows: a video you can watch right on the feed, or a cover, with the item's marks and
 * a link to the thing itself. For any item that has media, a mark or an outside link.
 */
export function FeedMediaRow({ item, kind, canHide, playing, onPlay, marks }: FeedMediaRowProps) {
  const { media } = item;
  const isVideo = item.mark?.contentType === 'video' || media?.type === 'youtube';
  const done = marks?.done ?? false;

  const title = (
    <h3 className="font-mono text-sm leading-snug font-semibold tracking-tight text-foreground">
      <Link href={item.href} className="hover:text-pcnGreen">
        {item.title}
      </Link>
    </h3>
  );

  const actions = (
    <span className="flex flex-wrap items-center gap-1.5">
      {marks && isVideo && (
        <>
          <MarkToggle
            active={marks.later}
            onToggle={marks.toggleLater}
            icon={Clock}
            label="ver después"
            title={marks.later ? 'Sacar de ver después' : 'Guardar para ver después'}
          />
          <MarkToggle
            active={marks.done}
            onToggle={marks.toggleDone}
            icon={Eye}
            label="visto"
            title={marks.done ? 'Desmarcar como visto' : 'Marcar como visto'}
          />
        </>
      )}
      {marks && !isVideo && (
        <>
          <MarkToggle
            active={marks.later}
            onToggle={marks.toggleLater}
            icon={BookmarkPlus}
            label="para leer"
            title={marks.later ? 'Sacar de para leer' : 'Guardar para leer'}
          />
          <MarkToggle
            active={marks.done}
            onToggle={marks.toggleDone}
            icon={BookOpenCheck}
            label="leído"
            title={marks.done ? 'Desmarcar como leído' : 'Marcar como leído'}
          />
        </>
      )}
      <span className="ml-auto flex items-center gap-1.5">
        {item.url && (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className={linkClassName}>
            abrir
            <ArrowUpRight className="size-3" />
          </a>
        )}
        <Link href={item.href} className={linkClassName}>
          ver en el sitio
          <ArrowUpRight className="size-3" />
        </Link>
      </span>
    </span>
  );

  return (
    <article className={cn(ruledCellClassName, 'flex flex-col gap-2 p-3')}>
      <span className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
        <span className={cn('border px-1 leading-4', kind.className)}>{item.tag ?? kind.tag}</span>
        {item.meta && <span className="min-w-0 truncate">{item.meta}</span>}
        {done && (
          <span className="ml-auto shrink-0 text-pcnGreen">✓ {isVideo ? 'visto' : 'leído'}</span>
        )}
        {canHide && <HideFeedItemButton item={item} className={cn(!done && 'ml-auto')} />}
      </span>

      {media?.type === 'youtube' ? (
        <>
          {/* Capped so a few videos in a row don't take over the whole feed. */}
          <div className="relative aspect-video w-full max-w-xl overflow-hidden rounded-sm border border-pcnGreen-200 bg-black">
            {playing ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${media.videoId}?autoplay=1&rel=0`}
                title={item.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="size-full border-0"
              />
            ) : (
              <button
                type="button"
                onClick={onPlay}
                aria-label={`Reproducir ${item.title}`}
                className="absolute inset-0 group focus-visible:ring-1 focus-visible:ring-pcnGreen focus-visible:outline-hidden focus-visible:ring-inset"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://i.ytimg.com/vi/${media.videoId}/hqdefault.jpg`}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    'size-full object-cover transition-[opacity,transform,filter] duration-300 group-hover:scale-[1.02] group-hover:opacity-100 group-hover:filter-none',
                    done ? 'opacity-50 filter-[grayscale(0.8)]' : 'opacity-85',
                  )}
                />
                <span className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.18)_0_1px,transparent_1px_3px)]" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-12 items-center justify-center rounded-sm border border-pcnGreen-500 bg-black/70 text-pcnGreen shadow-[0_0_22px_-4px_rgba(4,244,190,0.8)] transition-transform group-hover:scale-110">
                    <Play className="size-5 fill-current" />
                  </span>
                </span>
                {media.durationSeconds && (
                  <span className="absolute right-1.5 bottom-1.5 bg-black/80 px-1 font-mono text-[10px] text-pcnGreen tabular-nums">
                    {formatDuration(media.durationSeconds)}
                  </span>
                )}
              </button>
            )}
          </div>
          {title}
          {item.description && (
            <ExpandableText
              text={item.description}
              lines={2}
              className="text-xs leading-relaxed text-muted-foreground"
            />
          )}
        </>
      ) : (
        <div className="flex items-start gap-3">
          {media && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.src}
              alt=""
              loading="lazy"
              decoding="async"
              className={cn(
                'shrink-0 border border-pcnGreen-200 bg-black object-cover',
                media.shape === 'cover' && 'aspect-[2/3] w-16 rounded-sm',
                media.shape === 'avatar' && 'size-12 rounded-full',
                media.shape === 'logo' && 'size-12 rounded-sm object-contain p-1',
                done && 'opacity-50',
              )}
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {title}
            {item.description && (
              <ExpandableText
                text={item.description}
                className="text-xs leading-relaxed text-muted-foreground"
              />
            )}
          </div>
        </div>
      )}

      {actions}
    </article>
  );
}
