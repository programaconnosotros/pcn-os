'use client';

import { useMemo } from 'react';
import { ActivityHeatmap, countByDay, shiftDay } from '@/components/ui/activity-heatmap';

/** Changes per day, how many days had any, the longest run of days in a row and the last 30 days. */
export function changelogStats(dates: string[], today: string) {
  const { perDay, longestStreak } = countByDay(dates);
  const monthAgo = shiftDay(today, -29);
  return {
    perDay,
    stats: [
      { label: 'cambios', value: dates.length },
      { label: 'días con cambios', value: perDay.size },
      {
        label: 'racha más larga',
        value: longestStreak,
        unit: longestStreak === 1 ? 'día' : 'días',
      },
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
 * When the platform was being built: every week since the first change, one cell per day lit by
 * how many changes shipped (a day jumps to it).
 */
export function ChangelogPulse({ dates, today, onPickDay }: ChangelogPulseProps) {
  const { perDay, stats } = useMemo(() => changelogStats(dates, today), [dates, today]);
  const from = useMemo(
    () => dates.reduce((min, date) => (date < min ? date : min), today),
    [dates, today],
  );

  return (
    <ActivityHeatmap
      title="pulso del desarrollo"
      command={
        <>
          git log --since=<span className="text-pcnGreen">{from}</span>
        </>
      }
      stats={stats}
      perDay={perDay}
      from={from}
      today={today}
      describe={(count) =>
        count === 0 ? 'sin cambios' : count === 1 ? '1 cambio' : `${count} cambios`
      }
      onPickDay={onPickDay}
      className="mb-6"
    />
  );
}
