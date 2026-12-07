import type { CollaborationStats } from '@/lib/github-stats';
import { repoStats } from './repo';

const snapshot = (overrides: Partial<CollaborationStats> = {}) =>
  ({
    stars: 33,
    forks: 10,
    languages: [
      { name: 'TypeScript', percent: 98.5264 },
      { name: 'CSS', percent: 1.4 },
    ],
    linesOfCode: 266515,
    yearly: [
      { year: 2025, commits: 700, mergedPrs: 40, contributors: 5, weeklyCommits: [1, 2, 3] },
      { year: 2026, commits: 1094, mergedPrs: 64, contributors: 9, weeklyCommits: [5, 0, 7] },
    ],
    ...overrides,
  }) as CollaborationStats;

describe('repoStats', () => {
  it('takes the year entry as it is and the rest from the snapshot', () => {
    expect(repoStats(snapshot(), 2026)).toEqual({
      commits: 1094,
      mergedPrs: 64,
      contributors: 9,
      weekly: [5, 0, 7],
      stars: 33,
      forks: 10,
      language: '98,5% TypeScript',
      lines: '266.515',
    });
  });

  it('picks the entry of the year asked', () => {
    expect(repoStats(snapshot(), 2025)).toMatchObject({ commits: 700, weekly: [1, 2, 3] });
  });

  it('is zero for a year the snapshot does not have', () => {
    expect(repoStats(snapshot(), 2031)).toMatchObject({
      commits: 0,
      mergedPrs: 0,
      contributors: 0,
      weekly: [],
    });
    expect(repoStats(snapshot({ yearly: undefined }), 2026).commits).toBe(0);
  });

  it('leaves out the language and the lines the snapshot lacks', () => {
    const stats = repoStats(snapshot({ languages: [], linesOfCode: null }), 2026);
    expect(stats.language).toBeNull();
    expect(stats.lines).toBeNull();
  });
});
