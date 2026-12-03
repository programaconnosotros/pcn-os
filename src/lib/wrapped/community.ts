import type { CommunityStats } from '@/lib/community-stats';

// The accounts of the community, from the stats the site reads live.

export type AccountStats = {
  /** Accounts created in the year. */
  newAccounts: number;
  /** Accounts today. */
  total: number;
  /** Provinces with members today. */
  provinces: number;
};

export const accountStats = (
  stats: Pick<CommunityStats, 'members' | 'joinedByYear' | 'provinces'>,
  year: number,
): AccountStats => ({
  newAccounts: stats.joinedByYear.find(({ label }) => label === String(year))?.value ?? 0,
  total: stats.members,
  provinces: stats.provinces.length,
});
