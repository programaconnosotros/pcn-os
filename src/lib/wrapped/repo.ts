import type { CollaborationStats } from '@/lib/github-stats';
import { formatLines, formatPercent1 } from './format';

// The website repo's year, from the committed GitHub snapshot.

export type RepoStats = {
  commits: number;
  mergedPrs: number;
  contributors: number;
  /** Commits per week of the year, as the snapshot has them (the year in progress is short). */
  weekly: number[];
  stars: number;
  forks: number;
  /** `98,5% TypeScript`, or null when the snapshot has no languages. */
  language: string | null;
  /** `266.515`, or null when the snapshot never had the line count. */
  lines: string | null;
};

export const repoStats = (stats: CollaborationStats, year: number): RepoStats => {
  const entry = stats.yearly?.find((yearly) => yearly.year === year);
  const top = stats.languages[0];
  return {
    commits: entry?.commits ?? 0,
    mergedPrs: entry?.mergedPrs ?? 0,
    contributors: entry?.contributors ?? 0,
    weekly: entry?.weeklyCommits ?? [],
    stars: stats.stars,
    forks: stats.forks,
    language: top ? `${formatPercent1(top.percent)}% ${top.name}` : null,
    lines: stats.linesOfCode === null ? null : formatLines(stats.linesOfCode),
  };
};
