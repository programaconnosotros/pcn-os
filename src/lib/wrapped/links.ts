import { byMonthOf, conversationsOf, type ConversationInput } from './conversations';

// The links shared in the conversations of one year: how many, on how many sites and repos.

const withoutWww = (hostname: string) => hostname.replace(/^www\./, '');

/** The site a link points to: its host without `www.`, with `youtu.be` counted as YouTube. */
export const siteOf = (url: string): string | null => {
  try {
    const host = withoutWww(new URL(url).hostname.toLowerCase());
    return host === 'youtu.be' ? 'youtube.com' : host;
  } catch {
    return null;
  }
};

/** `owner/repo` (lowercase) of a github.com link, or null for any other link (gists included). */
export const repoOf = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    if (withoutWww(parsed.hostname.toLowerCase()) !== 'github.com') return null;
    const [owner, repo] = parsed.pathname.split('/').filter(Boolean);
    return owner && repo ? `${owner}/${repo}`.toLowerCase() : null;
  } catch {
    return null;
  }
};

export const TOP_SITES_COUNT = 6;

export type LinkStats = {
  /** Every appearance, a link shared twice counts twice. */
  links: number;
  sites: number;
  repos: number;
  /** Conversations of the year with at least one link. */
  withLink: number;
  /** Every conversation of the year. */
  conversations: number;
  /** The most shared sites; a tie keeps the order they first showed up in. */
  topSites: { site: string; count: number }[];
  byMonth: number[];
  peak: { month: number; count: number } | null;
};

export const linkStats = (conversations: ConversationInput[], year: number): LinkStats => {
  const inYear = conversationsOf(conversations, year);
  const sites = new Map<string, number>();
  const repos = new Set<string>();
  const linkDates: string[] = [];
  let links = 0;
  let withLink = 0;

  for (const { date, links: urls = [] } of inYear) {
    let hasLink = false;
    for (const url of urls) {
      const site = siteOf(url);
      if (!site) continue; // not a link we can read: neither counted nor listed
      hasLink = true;
      links += 1;
      linkDates.push(date);
      sites.set(site, (sites.get(site) ?? 0) + 1);
      const repo = repoOf(url);
      if (repo) repos.add(repo);
    }
    if (hasLink) withLink += 1;
  }

  const { months, peak } = byMonthOf(linkDates);
  return {
    links,
    sites: sites.size,
    repos: repos.size,
    withLink,
    conversations: inYear.length,
    // Map keeps insertion order and sort is stable, so ties stay in order of first appearance.
    topSites: [...sites]
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_SITES_COUNT)
      .map(([site, count]) => ({ site, count })),
    byMonth: months,
    peak,
  };
};
