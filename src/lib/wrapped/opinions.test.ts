import type { Stance } from '@/data/opiniones-tecnologia';
import { opinionStats, shortName, type OpinionTimelineInput } from './opinions';

const P: Stance = 'positiva';
const M: Stance = 'mixta';
const N: Stance = 'negativa';

/** A technology with its opinions, one per month starting in `from` (`YYYY-MM`). */
const tech = (name: string, stances: Stance[], from = '2026-01'): OpinionTimelineInput => {
  const [year, month] = from.split('-').map(Number);
  return {
    name,
    opinions: stances.map((stance, i) => ({
      date: `${year + Math.floor((month - 1 + i) / 12)}-${String(((month - 1 + i) % 12) + 1).padStart(2, '0')}-10`,
      stance,
    })),
  };
};

describe('shortName', () => {
  it('drops the final parenthesis only', () => {
    expect(shortName('MCP (Model Context Protocol)')).toBe('MCP');
    expect(shortName('Claude Code')).toBe('Claude Code');
    expect(shortName('A (b) c')).toBe('A (b) c');
  });
});

describe('opinionStats', () => {
  const data = [
    tech('Alfa', [P, M, P, P]),
    tech('Beta (extra)', [M, M, M, N]),
    tech('Gamma', [P, P]),
    tech('Delta', [M, P, P, P], '2025-11'), // starts in 2025: two of its opinions are 2026
    tech('Sin opiniones', []),
  ];

  it('counts the opinions of the year, the technologies and the stances', () => {
    const stats = opinionStats(data, 2026);
    expect(stats.count).toBe(12);
    expect(stats.technologies).toBe(4);
    expect(stats.byStance).toEqual({ positiva: 7, mixta: 4, negativa: 1 });
  });

  it('has the most discussed, all of them when they tie, with their opinions oldest first', () => {
    const { mostDiscussed } = opinionStats(data, 2026);
    expect(mostDiscussed?.count).toBe(4);
    expect(mostDiscussed?.names).toEqual(['Alfa', 'Beta']);
    expect(mostDiscussed?.rows).toEqual([
      { name: 'Alfa', stances: [P, M, P, P] },
      { name: 'Beta', stances: [M, M, M, N] },
    ]);
  });

  it('has a single most discussed when one leads', () => {
    const stats = opinionStats([tech('Alfa', [P, P, P]), tech('Beta', [M])], 2026);
    expect(stats.mostDiscussed?.names).toEqual(['Alfa']);
  });

  it('has the best received: most in favor, then fewer against, then more opinions, then file order', () => {
    expect(opinionStats(data, 2026).bestReceived).toMatchObject({
      name: 'Alfa',
      favor: 3,
      mixed: 1,
      against: 0,
    });

    // Same in favor: fewer against wins.
    const fewerAgainst = opinionStats([tech('A', [P, P, N]), tech('B', [P, P, M])], 2026);
    expect(fewerAgainst.bestReceived?.name).toBe('B');

    // Same in favor and against: more opinions wins.
    const moreOpinions = opinionStats([tech('A', [P, P]), tech('B', [P, P, M])], 2026);
    expect(moreOpinions.bestReceived?.name).toBe('B');

    // A full tie: the first in the file.
    const fileOrder = opinionStats([tech('A', [P, M]), tech('B', [P, M])], 2026);
    expect(fileOrder.bestReceived?.name).toBe('A');
  });

  it('has the one that divided the most: most "dividido", then larger share, then file order', () => {
    expect(opinionStats(data, 2026).mostDivided).toMatchObject({
      name: 'Beta',
      mixed: 3,
      total: 4,
    });

    // Same count: the larger share wins.
    const share = opinionStats([tech('A', [M, M, P, P]), tech('B', [M, M, P])], 2026);
    expect(share.mostDivided).toMatchObject({ name: 'B', mixed: 2, total: 3 });

    const fileOrder = opinionStats([tech('A', [M, P]), tech('B', [M, P])], 2026);
    expect(fileOrder.mostDivided?.name).toBe('A');
  });

  it('leaves a card out when nobody qualifies', () => {
    const onlyAgainst = opinionStats([tech('A', [N, N])], 2026);
    expect(onlyAgainst.bestReceived).toBeNull(); // nobody has an opinion in favor
    expect(onlyAgainst.mostDivided).toBeNull(); // nobody divided
    expect(onlyAgainst.mostDiscussed?.names).toEqual(['A']);
  });

  it('lists the technologies whose first opinion ever is in the year, in file order', () => {
    const stats = opinionStats(
      [
        tech('Zeta (z)', [P], '2026-05'),
        tech('Alfa', [P], '2025-12'), // first opinion in 2025
        tech('Beta', [M, P], '2026-01'),
        tech('Sin opiniones', []),
      ],
      2026,
    );
    expect(stats.newThisYear).toEqual(['Zeta', 'Beta']);
  });

  it('is empty for a year without opinions', () => {
    expect(opinionStats(data, 2031)).toEqual({
      count: 0,
      technologies: 0,
      byStance: { positiva: 0, mixta: 0, negativa: 0 },
      mostDiscussed: null,
      bestReceived: null,
      mostDivided: null,
      newThisYear: [],
    });
  });
});
