'use client';

import { useMemo } from 'react';
import { ActivityHeatmap, countByDay, shiftDay } from '@/components/ui/activity-heatmap';

/** What a year of someone's participation adds up to. */
export function profileActivityStats(dates: string[], today: string) {
  const from = shiftDay(today, -364);
  const inYear = dates.filter((date) => date >= from && date <= today);
  const { perDay, longestStreak } = countByDay(inYear);
  return {
    from,
    perDay,
    stats: [
      { label: 'participaciones', value: inYear.length },
      { label: 'días activos', value: perDay.size },
      {
        label: 'racha más larga',
        value: longestStreak,
        unit: longestStreak === 1 ? 'día' : 'días',
      },
    ],
  };
}

/**
 * The last 365 days of someone's participation in the community (what the timeline lists: talks,
 * advice, projects, conversations, events, changes they built…), one cell per day.
 */
export function ProfileActivityHeatmap({ dates, today }: { dates: string[]; today: string }) {
  const { from, perDay, stats } = useMemo(() => profileActivityStats(dates, today), [dates, today]);

  return (
    <ActivityHeatmap
      title="actividad en la comunidad"
      command="último año"
      stats={stats}
      perDay={perDay}
      from={from}
      today={today}
      describe={(count) =>
        count === 0 ? 'sin actividad' : count === 1 ? '1 participación' : `${count} participaciones`
      }
      className="mb-6"
    />
  );
}
