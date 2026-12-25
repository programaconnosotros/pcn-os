'use client';

import { EmptyState } from '@/components/empty-state';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRealtimeRefresh } from '@/components/realtime/realtime-refresh';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { TabBrackets, tabsListClassName, tabsTriggerClassName } from '@/components/ui/tab-styles';
import type { FeedItem, FeedKind } from '@/lib/feed';
import { cn } from '@/lib/utils';
import { useContentMarks } from '@/hooks/use-content-marks';
import { useVideoMarks } from '@/hooks/use-video-marks';
import { HideFeedItemButton } from './hide-feed-item-button';
import { FeedMediaRow, type FeedRowMarks } from './feed-media-row';
import { FeedNewsRow } from './feed-news-row';
import { FeedPulse, FeedPulseStrip, shiftDay } from './feed-pulse';
import { useFeedCursor, useNewSinceLastVisit } from './use-feed-navigation';

// `plural` names several items of a kind where the filter's label doesn't ("2 plataforma más").
const KINDS: Record<FeedKind, { label: string; tag: string; className: string; plural?: string }> =
  {
    evento: { label: 'eventos', tag: 'evento', className: 'border-rose-400/50 text-rose-300' },
    charla: {
      label: 'charlas',
      tag: 'charla',
      className: 'border-fuchsia-400/50 text-fuchsia-300',
    },
    fotos: { label: 'fotos', tag: 'galería', className: 'border-lime-400/50 text-lime-300' },
    setup: { label: 'setups', tag: 'setup', className: 'border-amber-400/50 text-amber-300' },
    proyecto: {
      label: 'proyectos',
      tag: 'proyecto',
      className: 'border-pink-400/50 text-pink-300',
    },
    conversacion: {
      label: 'conversaciones',
      tag: 'whatsapp',
      className: 'border-sky-400/50 text-sky-300',
    },
    changelog: {
      label: 'plataforma',
      plural: 'novedades de la plataforma',
      tag: 'changelog',
      className: 'border-pcnGreen-200 text-pcnGreen-700',
    },
    desarrollo: {
      label: 'desarrollo',
      plural: 'primeras contribuciones',
      tag: 'nuevo dev',
      className: 'border-violet-400/50 text-violet-300',
    },
    foro: { label: 'foro', tag: 'foro', className: 'border-cyan-400/50 text-cyan-300' },
    consejo: {
      label: 'consejos',
      tag: 'consejo',
      className: 'border-emerald-400/50 text-emerald-300',
    },
    anuncio: {
      label: 'anuncios',
      tag: 'anuncio',
      className: 'border-orange-400/50 text-orange-300',
    },
    noticia: { label: 'noticias', tag: 'noticia', className: 'border-red-300/50 text-red-200' },
    blog: { label: 'blog', tag: 'blog', className: 'border-pcnGreen-600 text-pcnGreen' },
    testimonio: {
      label: 'testimonios',
      tag: 'testimonio',
      className: 'border-yellow-300/50 text-yellow-200',
    },
    lugar: { label: 'lugares', tag: 'lugar', className: 'border-teal-400/50 text-teal-300' },
    empleo: { label: 'empleos', tag: 'empleo', className: 'border-blue-400/50 text-blue-300' },
    miembros: {
      label: 'miembros',
      tag: 'bienvenida',
      className: 'border-indigo-400/50 text-indigo-300',
    },
    video: { label: 'videos', tag: 'video', className: 'border-red-400/50 text-red-300' },
    lectura: { label: 'lecturas', tag: 'lectura', className: 'border-stone-300/50 text-stone-200' },
    curso: { label: 'cursos', tag: 'curso', className: 'border-green-400/50 text-green-300' },
    serie: { label: 'series', tag: 'serie', className: 'border-purple-400/50 text-purple-300' },
    influencer: {
      label: 'influencers',
      tag: 'influencer',
      className: 'border-slate-300/50 text-slate-200',
    },
    opinion: { label: 'opiniones', tag: 'opinión', className: 'border-sky-300/50 text-sky-200' },
    insignia: {
      label: 'insignias',
      tag: 'insignia',
      className: 'border-amber-300/50 text-amber-200',
    },
  };

type Filter = 'todo' | FeedKind;

/** A short, stable hash for each item, shown like a commit's in the feed's log. */
const shortHash = (id: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 7);
};

const timeFormat = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'America/Argentina/Buenos_Aires',
});

/** The time of day an item happened, when its sort key has one (some only know the day). */
const itemTime = (sortKey: string) => {
  if (!sortKey.includes('T')) return null;
  const date = new Date(sortKey);
  return Number.isNaN(date.getTime()) ? null : timeFormat.format(date);
};

const dayAnchor = (day: string) => `feed-dia-${day}`;

// A day with more than this many items of one kind (plus one: hiding a single item isn't worth a
// row) shows the first ones and folds the rest behind a "N más" row.
const PER_KIND_PER_DAY = 3;

/** Rows mounted at first, and how many more each time the reader nears the end: whole days. */
export const FEED_ROWS_PER_PAGE = 25;

/** Where a day's folded kind can be opened (or closed again), drawn after the row it belongs to. */
interface Fold {
  key: string;
  kind: FeedKind;
  hidden: number;
  expanded: boolean;
}

interface DayRow {
  item: FeedItem;
  fold?: Fold;
}

const dayLabel = (day: string, today: string) => {
  if (day === today) return 'hoy';
  if (day === shiftDay(today, -1)) return 'ayer';
  return new Date(`${day}T12:00:00`).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
};

function FeedRow({ item, canHide }: { item: FeedItem; canHide: boolean }) {
  const kind = KINDS[item.kind];

  const link = (
    <Link
      href={item.href}
      className={cn(
        !canHide && ruledCellClassName,
        'flex group flex-col gap-1.5 p-3',
        // Room on the first line for the admin's hide button, outside the link.
        canHide && 'pr-20',
      )}
    >
      <span className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
        <span className={cn('border px-1 leading-4', kind.className)}>{item.tag ?? kind.tag}</span>
        {item.meta && <span className="min-w-0 truncate">{item.meta}</span>}
        <ArrowUpRight className="ml-auto size-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-pcnGreen" />
      </span>

      <h3 className="font-mono text-sm leading-snug font-semibold tracking-tight text-foreground group-hover:text-pcnGreen">
        {item.title}
      </h3>

      {item.description && (
        <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
      )}

      {item.thumbs && item.thumbs.length > 0 && (
        <span className="mt-1 grid grid-cols-4 gap-1">
          {item.thumbs.map(({ id, src }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={id}
              src={src}
              alt=""
              loading="lazy"
              decoding="async"
              className="aspect-square w-full rounded-sm bg-black object-cover brightness-[0.85] transition group-hover:brightness-100"
            />
          ))}
        </span>
      )}
    </Link>
  );

  if (!canHide) return link;
  return (
    <div className={cn(ruledCellClassName, 'relative')}>
      {link}
      <HideFeedItemButton item={item} className="absolute top-3 right-3" />
    </div>
  );
}

/** The row that opens the rest of a day's kind, hung from the rail like the items. */
function FoldRow({
  fold,
  kind,
  onToggle,
}: {
  fold: Fold;
  kind: { label: string; className: string; plural?: string };
  onToggle: () => void;
}) {
  const noun = kind.plural ?? kind.label;
  return (
    <div className="relative grid grid-cols-1">
      <span
        aria-hidden
        className={cn(
          'absolute top-1/2 -left-4 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed bg-black',
          kind.className,
        )}
      />
      <button
        type="button"
        aria-expanded={fold.expanded}
        onClick={onToggle}
        className="flex group items-center gap-2 border-r border-b border-pcnGreen-200 px-3 py-2 text-left font-mono text-[11px] text-muted-foreground transition-colors hover:bg-pcnGreen/[0.04] hover:text-pcnGreen"
      >
        <span className={cn('border border-dashed px-1 leading-4 tabular-nums', kind.className)}>
          {fold.expanded ? '−' : '+'}
          {fold.hidden}
        </span>
        {fold.expanded ? `mostrar menos ${noun}` : `${fold.hidden} ${noun} más de este día`}
        <ChevronDown
          aria-hidden
          className={cn(
            'ml-auto size-3.5 transition-transform group-hover:translate-y-0.5',
            fold.expanded && 'rotate-180 group-hover:-translate-y-0.5',
          )}
        />
      </button>
    </div>
  );
}

const NO_IDS = new Set<string>();

/**
 * The ids of the items that arrived with the last live refresh, to highlight them. Nothing is new
 * on the first render, and a refresh that only removes items keeps the last highlight.
 */
function useFreshIds(items: FeedItem[]) {
  const [known, setKnown] = useState(items);
  const [fresh, setFresh] = useState(NO_IDS);
  if (items !== known) {
    const before = new Set(known.map((item) => item.id));
    const arrived = items.filter((item) => !before.has(item.id)).map((item) => item.id);
    setKnown(items);
    if (arrived.length > 0) setFresh(new Set(arrived));
  }
  return fresh;
}

interface FeedClientProps {
  items: FeedItem[];
  /** The community's current day, computed on the server so "hoy" matches the feed's days. */
  today: string;
  /** Pinned beside the feed on wide screens: the next event, announcements, partners. */
  aside?: ReactNode;
  /** Admins get a button on each item to take it off the feed for everyone. */
  isAdmin?: boolean;
}

export function FeedClient({ items, today, aside, isAdmin = false }: FeedClientProps) {
  const [filter, setFilterState] = useState<Filter>('todo');
  // How many rows are mounted; whole days, so a day never shows half. A new filter starts over.
  const [rowLimit, setRowLimit] = useState(FEED_ROWS_PER_PAGE);
  const setFilter = (value: Filter) => {
    setFilterState(value);
    setRowLimit(FEED_ROWS_PER_PAGE);
  };
  // Any change to what the feed shows (src/lib/realtime-signals.ts) re-reads it in place: new
  // items show up, deleted or hidden ones go away. The browser's scroll anchoring keeps whoever
  // is reading further down where they were.
  useRealtimeRefresh(['feed']);
  const fresh = useFreshIds(items);
  const [playing, setPlaying] = useState<string | null>(null);
  const videoMarks = useVideoMarks();
  const articleMarks = useContentMarks('article');
  const readIds = articleMarks.ids('read');
  const savedIds = articleMarks.ids('saved');

  const marksFor = (item: FeedItem): FeedRowMarks | undefined => {
    if (!item.mark) return undefined;
    const id = item.mark.contentId;
    if (item.mark.contentType === 'video')
      return {
        done: videoMarks.watched.has(id),
        later: videoMarks.later.has(id),
        toggleDone: () => videoMarks.toggleWatched(id),
        toggleLater: () => videoMarks.toggleLater(id),
      };
    return {
      done: readIds.has(id),
      later: savedIds.has(id),
      // Reading an article takes it off "para leer", as on /lectura.
      toggleDone: () =>
        articleMarks.set([
          { contentId: id, mark: 'read', value: !readIds.has(id) },
          ...(!readIds.has(id) && savedIds.has(id)
            ? [{ contentId: id, mark: 'saved' as const, value: false }]
            : []),
        ]),
      toggleLater: () => articleMarks.toggle(id, 'saved'),
    };
  };

  const counts = useMemo(() => {
    const byKind = new Map<FeedKind, number>();
    for (const item of items) byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1);
    return byKind;
  }, [items]);

  // Only offer filters for kinds that actually have something to show.
  const filters = useMemo<Filter[]>(
    () => ['todo', ...(Object.keys(KINDS) as FeedKind[]).filter((kind) => counts.has(kind))],
    [counts],
  );

  const visible = useMemo(
    () => items.filter((item) => filter === 'todo' || item.kind === filter),
    [items, filter],
  );

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggleFold = (key: string) =>
    setExpanded((keys) => {
      const next = new Set(keys);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  // Each day with its rows, a kind that fills the day folded after its first few. Filtering by a
  // kind shows it whole: that's what the reader asked to see.
  const byDay = useMemo(() => {
    const groups = new Map<string, FeedItem[]>();
    for (const item of visible) groups.set(item.day, [...(groups.get(item.day) ?? []), item]);
    return [...groups.entries()].map(([day, dayItems]) => {
      const totals = new Map<FeedKind, number>();
      for (const item of dayItems) totals.set(item.kind, (totals.get(item.kind) ?? 0) + 1);
      const seen = new Map<FeedKind, number>();
      const rows: DayRow[] = [];
      for (const item of dayItems) {
        const total = totals.get(item.kind)!;
        const index = (seen.get(item.kind) ?? 0) + 1;
        seen.set(item.kind, index);
        if (filter !== 'todo' || total <= PER_KIND_PER_DAY + 1) {
          rows.push({ item });
          continue;
        }
        const key = `${day}:${item.kind}`;
        const open = expanded.has(key);
        if (!open && index > PER_KIND_PER_DAY) continue;
        const fold = { key, kind: item.kind, hidden: total - PER_KIND_PER_DAY, expanded: open };
        const last = open ? index === total : index === PER_KIND_PER_DAY;
        rows.push(last ? { item, fold } : { item });
      }
      return { day, total: dayItems.length, rows };
    });
  }, [visible, filter, expanded]);
  const shown = byDay.flatMap(({ rows }) => rows.map(({ item }) => item));

  // The days mounted: each one that starts before the limit, so the last one shows whole.
  const mountedDays = useMemo(() => {
    let rows = 0;
    return byDay.filter((day) => {
      const fits = rows < rowLimit;
      rows += day.rows.length;
      return fits;
    });
  }, [byDay, rowLimit]);
  const hasMoreDays = mountedDays.length < byDay.length;
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMoreDays || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          setRowLimit((limit) => limit + FEED_ROWS_PER_PAGE);
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreDays, rowLimit]);

  // Going to a day (from the pulse, or to the last new item) mounts the feed down to it first,
  // then scrolls once it has rendered.
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);
  const showAllAndGo = (day: string, anchor: string) => {
    setFilterState('todo');
    // Every item down to that day: at least as many as the rows it takes.
    setRowLimit(Math.max(FEED_ROWS_PER_PAGE, items.filter((item) => item.day >= day).length));
    setPendingAnchor(anchor);
  };
  useEffect(() => {
    if (!pendingAnchor) return;
    document.getElementById(pendingAnchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setPendingAnchor(null);
  }, [pendingAnchor]);

  const newIds = useNewSinceLastVisit(items);
  // The line between what's new and what was already there, drawn after the last new item, only
  // when there's something older below it.
  const shownNew = shown.filter((item) => newIds.has(item.id));
  const lastNewId =
    shownNew.length > 0 && shownNew.length < shown.length ? shownNew.at(-1)!.id : null;

  const feedRef = useRef<HTMLDivElement>(null);
  useFeedCursor(feedRef);

  const [pulseOpen, setPulseOpen] = useState(false);
  const jumpToNew = () => {
    // The oldest of the new ones (the line goes after it), or wherever the feed starts.
    const oldestNew = items.filter((item) => newIds.has(item.id)).at(-1);
    showAllAndGo(oldestNew?.day ?? today, 'feed-nuevo');
  };
  // The same panel pinned in the side column or unfolded above the feed.
  const pulse = ({ weeks }: { weeks: number }) => (
    <FeedPulse
      items={items}
      today={today}
      kinds={KINDS}
      newCount={newIds.size}
      weeks={weeks}
      onPickDay={(day) => showAllAndGo(day, dayAnchor(day))}
      onPickKind={(kind) => {
        setFilter(kind);
        scrollTo('feed-top');
      }}
      onJumpToNew={jumpToNew}
    />
  );

  const scrollTo = (id: string) =>
    // After a filter change renders the target.
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mt-4" id="feed-top">
        {/* Pinned on large screens, so the filters stay at hand along the whole feed. */}
        <StickyHeader pinnedOnDesktop>
          <PageTitle path="feed" meta="tail -f comunidad.log" />

          {/* Scrolls sideways instead of wrapping when the window is narrow. */}
          <div className="-mx-1 mb-3 scrollbar-none overflow-x-auto px-1 pb-1">
            <div role="tablist" aria-label="Filtrar el feed" className={tabsListClassName}>
              {filters.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  data-state={filter === value ? 'active' : 'inactive'}
                  onClick={() => setFilter(value)}
                  className={tabsTriggerClassName}
                >
                  <TabBrackets>
                    {/* One inline run, so the count sits on the label's baseline. */}
                    <span>
                      {value === 'todo' ? 'todo' : KINDS[value].label}
                      <span aria-hidden className="ml-1 text-[9px] tabular-nums opacity-50">
                        {value === 'todo' ? items.length : counts.get(value)}
                      </span>
                    </span>
                  </TabBrackets>
                </button>
              ))}
            </div>
          </div>
        </StickyHeader>

        {/* One column of news, easy to read top to bottom, with the side panels pinned at its
            right when there's room for them. */}
        {/* The side column goes by the room the feed has, not the window: inside a PCN OS window
            the page is narrower than the screen. */}
        <div className="@container">
          <div className="flex items-start gap-6">
            <div className="max-w-3xl min-w-0 flex-1 pt-4" ref={feedRef}>
              {/* Without a side column, the pulse folds into one line above the feed. */}
              {items.length > 0 && (
                <div className="mb-2 flex flex-col gap-2 @[68rem]:hidden">
                  <FeedPulseStrip
                    items={items}
                    today={today}
                    newCount={newIds.size}
                    onJumpToNew={jumpToNew}
                    expanded={pulseOpen}
                    onToggle={() => setPulseOpen((open) => !open)}
                  />
                  {pulseOpen && pulse({ weeks: 26 })}
                </div>
              )}

              {byDay.length === 0 ? (
                <EmptyState
                  command="tail -f ~/feed"
                  output="(sin novedades)"
                  title="Nada nuevo por acá todavía"
                  description="Eventos, fotos, proyectos y temas nuevos de la comunidad van a aparecer acá."
                />
              ) : (
                // The feed as a commit graph: a rail down the left with a node per item, in its
                // kind's color, and the time and a short hash beside it on wide screens.
                <div className="relative mb-6 space-y-6 pt-4 [--rail:9px] sm:[--rail:81px]">
                  <span
                    aria-hidden
                    className="absolute top-6 bottom-0 left-(--rail) w-px bg-linear-to-b from-pcnGreen-400 via-pcnGreen-200 to-transparent"
                  >
                    {/* A signal running down the rail, like the log streaming in. */}
                    <span className="absolute -left-px h-16 w-[3px] animate-feed-signal bg-linear-to-b from-transparent via-pcnGreen to-transparent opacity-0 shadow-[0_0_10px_rgba(4,244,190,0.8)] motion-reduce:hidden" />
                  </span>

                  {mountedDays.map(({ day, total, rows }) => (
                    <section
                      key={day}
                      id={dayAnchor(day)}
                      className="scroll-mt-28 pl-[calc(var(--rail)+16px)]"
                    >
                      <h2 className="feed-reveal relative mb-2 flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">
                        <span
                          aria-hidden
                          className="absolute -left-4 size-2.5 -translate-x-1/2 rotate-45 border border-pcnGreen bg-black shadow-[0_0_10px_rgba(4,244,190,0.6)]"
                        />
                        <span className="text-pcnGreen">{'>'}</span>
                        <time dateTime={day} className="text-foreground">
                          {dayLabel(day, today)}
                        </time>
                        <span
                          aria-hidden
                          className="h-px flex-1 bg-linear-to-r from-pcnGreen-400 to-transparent"
                        />
                        <span className="tabular-nums">[{total}]</span>
                      </h2>
                      <RuledGrid className="grid-cols-1">
                        {rows.map(({ item, fold }) => {
                          const kind = KINDS[item.kind];
                          const isNew = newIds.has(item.id);
                          const time = itemTime(item.sortKey);
                          return (
                            <div
                              key={item.id}
                              className="feed-reveal relative grid scroll-mt-28 grid-cols-1"
                            >
                              <div
                                data-feed-item
                                data-new={isNew || undefined}
                                className="group/row relative grid grid-cols-1 outline-pcnGreen transition-colors data-cursor:z-10 data-cursor:bg-pcnGreen/[0.06] data-cursor:outline data-cursor:-outline-offset-1 data-new:shadow-[inset_2px_0_0_rgba(4,244,190,0.7)]"
                              >
                                {/* Time and hash, left of the rail. */}
                                <span
                                  aria-hidden
                                  className="absolute top-3 right-[calc(100%+34px)] hidden w-14 flex-col items-end font-mono leading-tight sm:flex"
                                >
                                  {time && (
                                    <span className="text-[11px] text-foreground/70 tabular-nums group-data-cursor/row:text-pcnGreen">
                                      {time}
                                    </span>
                                  )}
                                  <span
                                    className={cn(
                                      'text-[9px]',
                                      isNew ? 'text-pcnGreen' : 'text-muted-foreground/50',
                                    )}
                                  >
                                    {isNew ? 'nuevo' : shortHash(item.id)}
                                  </span>
                                </span>
                                {/* The node on the rail and the branch to the row. */}
                                <span
                                  aria-hidden
                                  className={cn(
                                    'absolute top-[22px] -left-4 h-px w-4 bg-current opacity-40',
                                    kind.className,
                                  )}
                                />
                                <span
                                  aria-hidden
                                  className={cn(
                                    'absolute top-[18px] -left-4 size-[9px] -translate-x-1/2 rounded-full border bg-current shadow-[0_0_10px_currentColor] transition-transform group-hover/row:scale-125 group-data-cursor/row:scale-150',
                                    kind.className,
                                  )}
                                >
                                  {isNew && (
                                    <span className="absolute inset-0 animate-ping rounded-full bg-current motion-reduce:hidden" />
                                  )}
                                </span>

                                <div
                                  data-fresh={fresh.has(item.id) || undefined}
                                  className="grid grid-cols-1 data-fresh:animate-feed-fresh motion-reduce:data-fresh:animate-none"
                                >
                                  {item.markdown ? (
                                    <FeedNewsRow item={item} kind={kind} canHide={isAdmin} />
                                  ) : item.media || item.mark || item.url ? (
                                    <FeedMediaRow
                                      item={item}
                                      kind={kind}
                                      canHide={isAdmin}
                                      playing={playing === item.id}
                                      onPlay={() => setPlaying(item.id)}
                                      marks={marksFor(item)}
                                    />
                                  ) : (
                                    <FeedRow item={item} canHide={isAdmin} />
                                  )}
                                </div>
                              </div>

                              {fold && (
                                <FoldRow
                                  fold={fold}
                                  kind={KINDS[fold.kind]}
                                  onToggle={() => toggleFold(fold.key)}
                                />
                              )}

                              {item.id === lastNewId && (
                                <div
                                  id="feed-nuevo"
                                  className="flex scroll-mt-40 items-center gap-2 border-r border-b border-pcnGreen-200 bg-pcnGreen/[0.04] px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] text-pcnGreen uppercase"
                                >
                                  <span>▲ nuevo desde tu última visita</span>
                                  <span
                                    aria-hidden
                                    className="h-px flex-1 bg-linear-to-r from-pcnGreen-400 to-transparent"
                                  />
                                  <span className="text-muted-foreground">ya lo viste ▼</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </RuledGrid>
                    </section>
                  ))}

                  {hasMoreDays && (
                    <div
                      ref={sentinelRef}
                      aria-live="polite"
                      className="relative pl-[calc(var(--rail)+16px)] font-mono text-xs text-muted-foreground tabular-nums"
                    >
                      <span className="text-pcnGreen-600">$ </span>tail -n +
                      {mountedDays.reduce((sum, { rows }) => sum + rows.length, 0)} — cargando días
                      anteriores… {mountedDays.length}/{byDay.length}
                    </div>
                  )}

                  {/* The end of the log. */}
                  {!hasMoreDays && (
                    <footer className="feed-reveal relative pl-[calc(var(--rail)+16px)] font-mono text-xs text-muted-foreground">
                      <span
                        aria-hidden
                        className="absolute top-1.5 left-(--rail) size-2 -translate-x-1/2 rounded-full border border-pcnGreen-400 bg-black"
                      />
                      <p className="text-pcnGreen-600">
                        -- EOF --{' '}
                        <span className="text-muted-foreground">
                          {visible.length} {visible.length === 1 ? 'entrada' : 'entradas'} en{' '}
                          {byDay.length} {byDay.length === 1 ? 'día' : 'días'}. Seguimos escuchando
                        </span>
                        <span
                          aria-hidden
                          className="ml-1 inline-block h-3 w-1.5 translate-y-0.5 animate-pulse bg-pcnGreen"
                        />
                      </p>
                      <button
                        type="button"
                        onClick={() => scrollTo('feed-top')}
                        className="mt-1 text-pcnGreen-700 transition-colors hover:text-pcnGreen"
                      >
                        $ cd ~/feed — volver arriba ↑
                      </button>
                    </footer>
                  )}
                </div>
              )}
            </div>
            {(aside || items.length > 0) && (
              <aside
                aria-label="Destacados"
                // Scrolls on its own if it's taller than the window, so its end stays reachable.
                className="sticky top-[calc(var(--sticky-header-offset,0px)+1rem)] mb-14 hidden max-h-[calc(100dvh-var(--sticky-header-offset,0px)-var(--news-ticker-height)-2rem)] w-72 shrink-0 scrollbar-none overflow-y-auto *:shrink-0 @[68rem]:flex @[68rem]:flex-col @[68rem]:gap-3"
              >
                {items.length > 0 && pulse({ weeks: 16 })}
                {aside}
              </aside>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
