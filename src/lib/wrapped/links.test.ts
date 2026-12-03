import type { ConversationInput } from './conversations';
import { linkStats, repoOf, siteOf } from './links';

describe('siteOf', () => {
  it('is the host without www, and youtu.be counts as youtube.com', () => {
    expect(siteOf('https://www.github.com/a/b')).toBe('github.com');
    expect(siteOf('https://GitHub.com/a/b')).toBe('github.com');
    expect(siteOf('https://youtu.be/abc')).toBe('youtube.com');
    expect(siteOf('https://www.youtube.com/watch?v=1')).toBe('youtube.com');
    expect(siteOf('https://gist.github.com/a/1')).toBe('gist.github.com');
  });

  it('ignores what is not a URL', () => {
    expect(siteOf('not a url')).toBeNull();
    expect(siteOf('')).toBeNull();
  });
});

describe('repoOf', () => {
  it('is owner/repo in lowercase for github.com links', () => {
    expect(repoOf('https://github.com/Owner/Repo')).toBe('owner/repo');
    expect(repoOf('https://www.github.com/owner/repo/issues/3')).toBe('owner/repo');
  });

  it('is null for gists, other hosts, a bare profile and invalid URLs', () => {
    expect(repoOf('https://gist.github.com/owner/abc123')).toBeNull();
    expect(repoOf('https://gitlab.com/owner/repo')).toBeNull();
    expect(repoOf('https://github.com/owner')).toBeNull();
    expect(repoOf('nope')).toBeNull();
  });
});

const conv = (date: string, links?: string[]): ConversationInput => ({
  title: `c-${date}-${links?.length ?? 0}`,
  date,
  participants: [],
  links,
});

describe('linkStats', () => {
  const data: ConversationInput[] = [
    conv('2025-12-01', ['https://github.com/old/year']), // another year: left out
    conv('2026-02-01', ['https://github.com/Foo/Bar', 'https://www.github.com/foo/bar']),
    conv('2026-02-02', ['https://youtu.be/1', 'https://youtube.com/watch?v=2', 'https://x.com/a']),
    conv('2026-04-01', ['https://gist.github.com/me/1', 'https://linkedin.com/in/me', 'broken']),
    conv('2026-04-02', []),
    conv('2026-06-01'),
  ];

  it('counts every appearance, distinct sites and distinct repos', () => {
    const stats = linkStats(data, 2026);
    expect(stats.links).toBe(7); // the broken one is not a link
    expect(stats.sites).toBe(5); // github.com, youtube.com, x.com, gist.github.com, linkedin.com
    expect(stats.repos).toBe(1); // Foo/Bar twice is one repo; the gist is not a repo
  });

  it('counts the conversations of the year and the ones with a link', () => {
    const stats = linkStats(data, 2026);
    expect(stats.conversations).toBe(5);
    expect(stats.withLink).toBe(3);
  });

  it('ranks sites by links, and a tie keeps the order they first appeared in', () => {
    const stats = linkStats(data, 2026);
    expect(stats.topSites).toEqual([
      { site: 'github.com', count: 2 },
      { site: 'youtube.com', count: 2 },
      { site: 'x.com', count: 1 },
      { site: 'gist.github.com', count: 1 },
      { site: 'linkedin.com', count: 1 },
    ]);
  });

  it('keeps six sites at most', () => {
    const urls = Array.from({ length: 9 }, (_, i) => `https://site${i}.com/x`);
    expect(linkStats([conv('2026-01-01', urls)], 2026).topSites).toHaveLength(6);
  });

  it('spreads links over the months and marks the peak', () => {
    const stats = linkStats(data, 2026);
    expect(stats.byMonth).toEqual([0, 5, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(stats.peak).toEqual({ month: 1, count: 5 });
  });

  it('is all zeros for a year with no conversations', () => {
    expect(linkStats(data, 2030)).toMatchObject({
      links: 0,
      sites: 0,
      repos: 0,
      withLink: 0,
      conversations: 0,
      topSites: [],
      peak: null,
    });
  });
});
