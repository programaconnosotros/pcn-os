'use client';

import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/utils';

export const shiftDay = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const weekdayOf = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const monthLabel = (day: string) => {
  const date = new Date(`${day}T12:00:00Z`);
  const month = date.toLocaleDateString('es-AR', { month: 'short', timeZone: 'UTC' });
  // January carries the year, so a long history still reads at a glance.
  return date.getUTCMonth() === 0 ? `${month} ${date.getUTCFullYear()}` : month;
};

const WEEKDAYS = ['lun', '', 'mié', '', 'vie', '', ''];

const level = (count: number) => (count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3);

const LEVELS = [
  'bg-pcnGreen/[0.06]',
  'bg-pcnGreen/30',
  'bg-pcnGreen/60',
  'bg-pcnGreen shadow-[0_0_8px_rgba(4,244,190,0.7)]',
];

/** How many things happened each day, and the longest run of days in a row with any. */
export function countByDay(dates: string[]) {
  const perDay = new Map<string, number>();
  for (const date of dates) perDay.set(date, (perDay.get(date) ?? 0) + 1);

  let longestStreak = 0;
  for (const day of perDay.keys()) {
    if (perDay.has(shiftDay(day, -1))) continue; // not the start of a run
    let run = 0;
    for (let current = day; perDay.has(current); current = shiftDay(current, 1)) run++;
    longestStreak = Math.max(longestStreak, run);
  }
  return { perDay, longestStreak };
}

export interface HeatmapStat {
  label: string;
  value: number;
  unit?: string;
}

interface ActivityHeatmapProps {
  /** The panel's name, for its header and for screen readers. */
  title: string;
  /** A command beside the title, as the terminal would run it. */
  command?: React.ReactNode;
  stats: HeatmapStat[];
  perDay: Map<string, number>;
  /** First day drawn (its week is drawn whole) and the last one, today. */
  from: string;
  today: string;
  /** How a day's count reads: `(n) => '3 cambios'`. */
  describe: (_count: number) => string;
  /** Makes the lit days buttons that go to that day. */
  onPickDay?: (_day: string) => void;
  className?: string;
}

/**
 * A contribution map: one column per week, one cell per day lit by how much happened, with a
 * row of totals above. It scrolls sideways when the weeks don't fit and opens on the latest.
 */
export function ActivityHeatmap({
  title,
  command,
  stats,
  perDay,
  from,
  today,
  describe,
  onPickDay,
  className,
}: ActivityHeatmapProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const weeks = useMemo(() => {
    const start = shiftDay(from, -weekdayOf(from));
    const end = shiftDay(today, 6 - weekdayOf(today));
    const result: string[][] = [];
    for (let day = start; day <= end; day = shiftDay(day, 7))
      result.push(Array.from({ length: 7 }, (_, i) => shiftDay(day, i)));
    return result;
  }, [from, today]);

  // Open on the latest weeks, and stay there as the panel resizes (a sidebar opening after the
  // first paint narrows it).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const pinToEnd = () => (scroller.scrollLeft = scroller.scrollWidth);
    pinToEnd();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(pinToEnd);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [weeks.length]);

  const columns = `1.75rem repeat(${weeks.length}, 0.6875rem)`;
  const cell = 'size-[0.6875rem] rounded-[2px]';

  // `w-0 min-w-full`: the map can be wider than the page, and without it its width would
  // stretch the page instead of scrolling inside the panel.
  return (
    <div
      role="region"
      aria-label={title}
      className={cn(
        'relative w-0 min-w-full overflow-hidden border border-pcnGreen-200 bg-black/40',
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-pcnGreen-200 px-3 py-2 font-mono text-[11px] tracking-[0.12em] whitespace-nowrap text-pcnGreen-600 uppercase">
        <span className="text-pcnGreen-300">{'// '}</span>
        {title}
        {command && (
          <span className="ml-auto truncate tracking-normal text-muted-foreground normal-case">
            <span className="text-pcnGreen-600">$ </span>
            {command}
          </span>
        )}
      </div>

      <dl
        className={cn(
          'grid grid-cols-2 border-b border-pcnGreen-200',
          stats.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3',
        )}
      >
        {stats.map(({ label, value, unit }) => (
          <div
            key={label}
            className="flex flex-col gap-1 border-r border-b border-pcnGreen-200 px-3 py-2.5 last:border-r-0 max-sm:nth-[2n]:border-r-0 sm:border-b-0"
          >
            <dd className="font-mono text-2xl leading-none font-semibold text-pcnGreen tabular-nums [text-shadow:0_0_16px_rgba(4,244,190,0.55)]">
              {value}
              {unit && <span className="ml-1 text-xs font-normal text-pcnGreen-600">{unit}</span>}
            </dd>
            <dt className="order-last font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              {label}
            </dt>
          </div>
        ))}
      </dl>

      <div ref={scrollerRef} className="scrollbar-thin overflow-x-auto p-3">
        <div className="flex w-max flex-col gap-1">
          <div
            aria-hidden
            className="grid gap-[3px] font-mono text-[9px] text-muted-foreground"
            style={{ gridTemplateColumns: columns }}
          >
            <span />
            {weeks.map((week, i) => (
              <span key={week[0]} className="overflow-visible whitespace-nowrap">
                {i === 0 || week[0].slice(0, 7) !== weeks[i - 1][0].slice(0, 7)
                  ? monthLabel(week[0])
                  : ''}
              </span>
            ))}
          </div>
          <div
            role="group"
            aria-label="Actividad por día"
            className="grid grid-flow-col grid-rows-7 gap-[3px]"
            style={{ gridTemplateColumns: columns }}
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
            {weeks.flat().map((day) => {
              if (day > today) return <span key={day} className={cell} />;
              const count = perDay.get(day) ?? 0;
              const label = `${describe(count)} · ${longDate(day)}`;
              const look = cn(
                cell,
                LEVELS[level(count)],
                day === today && 'ring-1 ring-pcnGreen-500 ring-offset-1 ring-offset-black',
              );
              return onPickDay ? (
                <button
                  key={day}
                  type="button"
                  title={label}
                  aria-label={label}
                  disabled={count === 0}
                  onClick={() => onPickDay(day)}
                  className={cn(
                    look,
                    'transition-transform enabled:cursor-pointer enabled:hover:z-10 enabled:hover:scale-150 enabled:hover:ring-1 enabled:hover:ring-pcnGreen',
                  )}
                />
              ) : (
                <span key={day} role="img" title={label} aria-label={label} className={look} />
              );
            })}
          </div>
          <div
            aria-hidden
            className="mt-1 flex items-center justify-end gap-1 font-mono text-[9px] text-muted-foreground"
          >
            menos
            {LEVELS.map((className) => (
              <span key={className} className={cn(cell, className)} />
            ))}
            más
          </div>
        </div>
      </div>
    </div>
  );
}
