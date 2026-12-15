'use client';

import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/utils';

const shiftDay = (day: string, days: number) => {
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

/** Changes per day, how many days had any, the longest run of days in a row and the last 30 days. */
export function changelogStats(dates: string[], today: string) {
  const perDay = new Map<string, number>();
  for (const date of dates) perDay.set(date, (perDay.get(date) ?? 0) + 1);

  let longest = 0;
  for (const day of perDay.keys()) {
    if (perDay.has(shiftDay(day, -1))) continue; // not the start of a run
    let run = 0;
    for (let current = day; perDay.has(current); current = shiftDay(current, 1)) run++;
    longest = Math.max(longest, run);
  }

  const monthAgo = shiftDay(today, -29);
  return {
    perDay,
    stats: [
      { label: 'cambios', value: dates.length },
      { label: 'días con cambios', value: perDay.size },
      { label: 'racha más larga', value: longest, unit: longest === 1 ? 'día' : 'días' },
      { label: 'últimos 30 días', value: dates.filter((date) => date >= monthAgo).length },
    ],
  };
}

interface ChangelogPulseProps {
  /** The day of every change shown (one per entry, repeated). */
  dates: string[];
  today: string;
  onPickDay: (_day: string) => void;
}

/**
 * When the platform was being built: a contribution map of every week since the first change,
 * one cell per day lit by how many changes shipped (a day jumps to it). It scrolls sideways on
 * narrow screens and opens on the latest weeks.
 */
export function ChangelogPulse({ dates, today, onPickDay }: ChangelogPulseProps) {
  const { perDay, stats } = useMemo(() => changelogStats(dates, today), [dates, today]);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const weeks = useMemo(() => {
    const first = dates.reduce((min, date) => (date < min ? date : min), today);
    const start = shiftDay(first, -weekdayOf(first));
    const end = shiftDay(today, 6 - weekdayOf(today));
    const result: string[][] = [];
    for (let day = start; day <= end; day = shiftDay(day, 7))
      result.push(Array.from({ length: 7 }, (_, i) => shiftDay(day, i)));
    return result;
  }, [dates, today]);

  // Open on the latest weeks, and stay there as the panel resizes (the sidebar opening after
  // the first paint narrows it).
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

  // `w-0 min-w-full`: the map is wider than the page, and without it its width would stretch the
  // page instead of scrolling inside the panel.
  return (
    <div
      role="region"
      aria-label="Pulso del desarrollo"
      className="relative mb-6 w-0 min-w-full overflow-hidden border border-pcnGreen-200 bg-black/40"
    >
      <div className="flex items-center gap-2 border-b border-pcnGreen-200 px-3 py-2 font-mono text-[11px] tracking-[0.12em] whitespace-nowrap text-pcnGreen-600 uppercase">
        <span className="text-pcnGreen-300">{'// '}</span>pulso del desarrollo
        <span className="ml-auto truncate tracking-normal text-muted-foreground normal-case">
          <span className="text-pcnGreen-600">$ </span>git log --since=
          <span className="text-pcnGreen">{weeks[0]?.[0]}</span>
        </span>
      </div>

      <dl className="grid grid-cols-2 border-b border-pcnGreen-200 sm:grid-cols-4">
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
            aria-label="Cambios por día"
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
              if (day > today) return <span key={day} className="size-[0.6875rem]" />;
              const count = perDay.get(day) ?? 0;
              const title = `${count === 0 ? 'sin cambios' : count === 1 ? '1 cambio' : `${count} cambios`} · ${longDate(day)}`;
              return (
                <button
                  key={day}
                  type="button"
                  title={title}
                  aria-label={title}
                  disabled={count === 0}
                  onClick={() => onPickDay(day)}
                  className={cn(
                    'size-[0.6875rem] rounded-[2px] transition-transform enabled:cursor-pointer enabled:hover:z-10 enabled:hover:scale-150 enabled:hover:ring-1 enabled:hover:ring-pcnGreen',
                    LEVELS[level(count)],
                    day === today && 'ring-1 ring-pcnGreen-500 ring-offset-1 ring-offset-black',
                  )}
                />
              );
            })}
          </div>
          <div
            aria-hidden
            className="mt-1 flex items-center justify-end gap-1 font-mono text-[9px] text-muted-foreground"
          >
            menos
            {LEVELS.map((className) => (
              <span key={className} className={cn('size-[0.6875rem] rounded-[2px]', className)} />
            ))}
            más
          </div>
        </div>
      </div>
    </div>
  );
}
