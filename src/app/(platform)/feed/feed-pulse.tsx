'use client';

import { useMemo } from 'react';
import type { FeedItem, FeedKind } from '@/lib/feed';
import { cn } from '@/lib/utils';

const WEEKS = 30;
const WEEKDAYS = ['lun', '', 'mié', '', 'vie', '', ''];

export const shiftDay = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const shortDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

const monthLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-AR', { month: 'short', timeZone: 'UTC' });

// A column names its month where the month starts; the first one only if it has room before
// the next label.
const startsMonth = (weeks: string[][], i: number) =>
  i === 0
    ? monthLabel(weeks[0][0]) === monthLabel(weeks[Math.min(2, weeks.length - 1)][0])
    : monthLabel(weeks[i][0]) !== monthLabel(weeks[i - 1][0]);

const level = (count: number) => (count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3);

const LEVELS = [
  'bg-pcnGreen/[0.06]',
  'bg-pcnGreen/30',
  'bg-pcnGreen/60',
  'bg-pcnGreen shadow-[0_0_8px_rgba(4,244,190,0.7)]',
];

interface FeedPulseProps {
  items: FeedItem[];
  today: string;
  kinds: Record<FeedKind, { label: string; className: string }>;
  /** Items that arrived since the reader's last visit. */
  newCount: number;
  onPickDay: (_day: string) => void;
  onPickKind: (_kind: FeedKind) => void;
  onJumpToNew: () => void;
}

/**
 * The top of the feed: how alive the community is. A contribution-style map of the last weeks
 * (a day jumps to it), today's and the week's count, the streak of days with something new, and
 * a bar of what the feed is made of (a kind filters by it).
 */
export function FeedPulse({
  items,
  today,
  kinds,
  newCount,
  onPickDay,
  onPickKind,
  onJumpToNew,
}: FeedPulseProps) {
  const perDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.day, (counts.get(item.day) ?? 0) + 1);
    return counts;
  }, [items]);

  const weeks = useMemo(() => {
    const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
    const start = shiftDay(today, -(weekday + 7 * (WEEKS - 1)));
    return Array.from({ length: WEEKS }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => shiftDay(start, week * 7 + day)),
    );
  }, [today]);

  const weekAgo = shiftDay(today, -6);
  const todayCount = perDay.get(today) ?? 0;
  const weekCount = items.filter((item) => item.day >= weekAgo).length;

  // Consecutive days with something new, ending today (or yesterday, if today is still quiet).
  let streak = 0;
  for (let day = todayCount > 0 ? today : shiftDay(today, -1); perDay.has(day);)
    (streak++, (day = shiftDay(day, -1)));

  const mix = useMemo(() => {
    const counts = new Map<FeedKind, number>();
    for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  const stats = [
    { label: 'hoy', value: todayCount },
    { label: 'últimos 7 días', value: weekCount },
    { label: streak === 1 ? 'día de racha' : 'días de racha', value: streak },
  ];

  return (
    <div
      role="region"
      aria-label="Pulso de la comunidad"
      className="feed-reveal relative mb-2 overflow-hidden border border-pcnGreen-200 bg-black/40"
    >
      {/* A faint sweep across the panel, like a radar catching activity. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 animate-feed-sweep bg-linear-to-r from-transparent via-pcnGreen/[0.06] to-transparent motion-reduce:hidden"
      />

      <div className="flex items-center gap-2 border-b border-pcnGreen-200 px-3 py-2 font-mono text-[11px] tracking-[0.18em] text-pcnGreen-600 uppercase">
        <span className="text-pcnGreen-300">{'// '}</span>pulso de la comunidad
        <span className="ml-auto flex items-center gap-1.5 tracking-normal normal-case">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-pcnGreen opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-pcnGreen" />
          </span>
          <span className="text-pcnGreen">en vivo</span>
        </span>
      </div>

      <dl className="grid grid-cols-3 border-b border-pcnGreen-200">
        {stats.map(({ label, value }) => (
          <div
            key={label}
            className="flex flex-col gap-1 border-r border-pcnGreen-200 px-3 py-2.5 last:border-r-0"
          >
            <dd className="font-mono text-3xl leading-none font-semibold text-pcnGreen tabular-nums [text-shadow:0_0_16px_rgba(4,244,190,0.55)]">
              {String(value).padStart(2, '0')}
            </dd>
            <dt className="order-last font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              {label}
            </dt>
          </div>
        ))}
      </dl>

      {/* The weeks stretch to the panel's width; labels share the cells' columns. */}
      <div className="flex flex-col gap-1 p-3">
        <div
          aria-hidden
          className="grid gap-[3px] font-mono text-[9px] text-muted-foreground"
          style={{ gridTemplateColumns: `1.75rem repeat(${WEEKS}, minmax(0, 1fr))` }}
        >
          <span />
          {weeks.map((week, i) => (
            <span key={week[0]} className="overflow-visible whitespace-nowrap">
              {startsMonth(weeks, i) ? monthLabel(week[0]) : ''}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-label="Actividad por día"
          className="grid grid-flow-col grid-rows-7 gap-[3px]"
          style={{ gridTemplateColumns: `1.75rem repeat(${WEEKS}, minmax(0, 1fr))` }}
        >
          {WEEKDAYS.map((label, i) => (
            <span
              key={i}
              aria-hidden
              className="flex items-center font-mono text-[9px] leading-none text-muted-foreground"
            >
              {label}
            </span>
          ))}
          {weeks.flat().map((day, i) => {
            if (day > today) return <span key={day} className="aspect-square max-h-4" />;
            const count = perDay.get(day) ?? 0;
            const title = `${count === 0 ? 'nada' : count === 1 ? '1 cosa' : `${count} cosas`} · ${shortDate(day)}`;
            return (
              <button
                key={day}
                type="button"
                title={title}
                aria-label={title}
                disabled={count === 0}
                onClick={() => onPickDay(day)}
                style={{ animationDelay: `${i * 5}ms` }}
                className={cn(
                  'aspect-square max-h-4 w-full animate-feed-cell rounded-[2px] transition-transform enabled:cursor-pointer enabled:hover:z-10 enabled:hover:scale-150 enabled:hover:ring-1 enabled:hover:ring-pcnGreen motion-reduce:animate-none',
                  LEVELS[level(count)],
                  day === today && 'ring-1 ring-pcnGreen-500 ring-offset-1 ring-offset-black',
                )}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-end gap-1 font-mono text-[9px] text-muted-foreground">
          menos
          {LEVELS.map((className) => (
            <span key={className} className={cn('size-[9px] rounded-[2px]', className)} />
          ))}
          más
        </div>
      </div>

      {mix.length > 0 && (
        <div className="border-t border-pcnGreen-200 px-3 py-2.5">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-pcnGreen/[0.06]">
            {mix.map(([kind, count]) => (
              <button
                key={kind}
                type="button"
                title={`${kinds[kind].label}: ${count}`}
                aria-label={`Ver ${kinds[kind].label}`}
                onClick={() => onPickKind(kind)}
                style={{ flexGrow: count }}
                className={cn(
                  'h-full basis-0 bg-current opacity-80 transition-opacity hover:opacity-100',
                  kinds[kind].className,
                )}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
            {mix.slice(0, 6).map(([kind, count]) => (
              <button
                key={kind}
                type="button"
                onClick={() => onPickKind(kind)}
                className="flex items-center gap-1 transition-colors hover:text-foreground"
              >
                <span className={cn('size-1.5 rounded-full bg-current', kinds[kind].className)} />
                {kinds[kind].label} <span className="tabular-nums opacity-60">{count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {newCount > 0 && (
        <button
          type="button"
          onClick={onJumpToNew}
          className="flex w-full items-center gap-2 border-t border-pcnGreen-200 bg-pcnGreen/[0.07] px-3 py-2 text-left font-mono text-[11px] text-pcnGreen transition-colors hover:bg-pcnGreen/[0.12]"
        >
          <span className="size-1.5 animate-pulse rounded-full bg-pcnGreen" />
          {newCount === 1 ? '1 cosa nueva' : `${newCount} cosas nuevas`} desde tu última visita
          <span className="ml-auto">ver ↓</span>
        </button>
      )}

      <p className="hidden items-center gap-3 border-t border-pcnGreen-200 px-3 py-1.5 font-mono text-[10px] text-muted-foreground md:flex">
        <span>
          <Kbd>j</Kbd>
          <Kbd>k</Kbd> moverse
        </span>
        <span>
          <Kbd>enter</Kbd> abrir
        </span>
        <span>
          <Kbd>esc</Kbd> soltar
        </span>
      </p>
    </div>
  );
}

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="mr-0.5 border border-pcnGreen-200 bg-black/60 px-1 text-pcnGreen-600">
    {children}
  </kbd>
);
