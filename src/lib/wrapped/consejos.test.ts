import type { ConversationInput } from './conversations';
import {
  consejoCutoff,
  consejoStats,
  handWrittenCount,
  pickFortunes,
  topicStats,
  type ConsejoInput,
  type FortuneSource,
} from './consejos';

const conv = (date: string, title: string): ConversationInput => ({
  date,
  title,
  participants: [],
});
const consejo = (
  date: string,
  title: string,
  member: string,
  tags: string[] = ['ia'],
): ConsejoInput => ({ date, title, member, tags });

describe('consejoCutoff', () => {
  const conversations = [conv('2026-03-01', 'a'), conv('2026-10-02', 'b'), conv('2026-12-03', 'c')];

  it('is the date of the last consejo of the year when conversations go on after it', () => {
    const consejos = [consejo('2026-03-01', 'a', 'X'), consejo('2026-10-02', 'b', 'Y')];
    expect(consejoCutoff(consejos, conversations, 2026)).toBe('2026-10-02');
  });

  it('is null when the last consejo is from the day of the last conversation or later', () => {
    const sameDay = [consejo('2026-12-03', 'c', 'X')];
    expect(consejoCutoff(sameDay, conversations, 2026)).toBeNull();
    const later = [consejo('2026-12-20', 'z', 'X')];
    expect(consejoCutoff(later, conversations, 2026)).toBeNull();
  });

  it('is null for a year without consejos', () => {
    expect(consejoCutoff([consejo('2025-05-01', 'a', 'X')], conversations, 2026)).toBeNull();
  });
});

describe('consejoStats', () => {
  const conversations = [
    conv('2026-03-01', 'a'),
    conv('2026-03-01', 'b'),
    conv('2026-03-09', 'c'),
    conv('2026-03-20', 'd'),
    conv('2026-04-10', 'e'), // after the cutoff
    conv('2025-03-01', 'old'),
  ];
  const consejos = [
    consejo('2026-03-01', 'a', 'X'),
    consejo('2026-03-01', 'a', 'Y'), // same conversation, other member
    consejo('2026-03-01', 'b', 'X'),
    consejo('2026-03-20', 'd', 'Z'),
    consejo('2025-03-01', 'old', 'Q'),
  ];

  it('counts consejos, authors, days and conversations with a consejo', () => {
    const stats = consejoStats(consejos, conversations, 2026, '2026-03-20');
    expect(stats.count).toBe(4);
    expect(stats.authors).toBe(3);
    expect(stats.days).toBe(2);
    expect(stats.withConsejo).toBe(3);
  });

  it('counts conversations up to the cutoff and works out how many in ten', () => {
    const stats = consejoStats(consejos, conversations, 2026, '2026-03-20');
    expect(stats.conversationsUntilCutoff).toBe(4);
    expect(stats.outOfTen).toBe(8); // 3 of 4 is 7.5, rounded
  });

  it('counts every conversation of the year when there is no cutoff', () => {
    const stats = consejoStats(consejos, conversations, 2026, null);
    expect(stats.conversationsUntilCutoff).toBe(5);
    expect(stats.outOfTen).toBe(6); // 3 of 5
  });

  it('is zero for a year without consejos or conversations', () => {
    expect(consejoStats(consejos, conversations, 2030, null)).toMatchObject({
      count: 0,
      authors: 0,
      days: 0,
      withConsejo: 0,
      conversationsUntilCutoff: 0,
      outOfTen: 0,
    });
  });
});

describe('topicStats', () => {
  const t = (tags: string[], date = '2026-02-01') => consejo(date, 'x', 'M', tags);

  it('counts a consejo once per topic and ranks them', () => {
    const stats = topicStats(
      [t(['ia', 'ia', 'testing']), t(['ia']), t(['testing']), t(['ia', 'carrera'])],
      2026,
    );
    expect(stats.total).toBe(4);
    expect(stats.topicCount).toBe(3);
    expect(stats.winner).toEqual({ name: 'ia', count: 3 });
    expect(stats.top10).toEqual([
      { name: 'ia', count: 3 },
      { name: 'testing', count: 2 },
      { name: 'carrera', count: 1 },
    ]);
    expect(stats.currentPercent).toBe(75);
  });

  it('keeps ties in order of first appearance', () => {
    const stats = topicStats(
      [t(['testing']), t(['carrera']), t(['seguridad']), t(['ia', 'ia'])],
      2026,
    );
    expect(stats.top10.map(({ name }) => name)).toEqual(['testing', 'carrera', 'seguridad', 'ia']);
  });

  it('cuts the ranking at ten and the top at three', () => {
    const tags = Array.from({ length: 12 }, (_, i) => `t${i}`);
    const stats = topicStats(
      tags.map((tag) => t([tag])),
      2026,
    );
    expect(stats.topicCount).toBe(12);
    expect(stats.top10).toHaveLength(10);
    expect(stats.top3).toHaveLength(3);
  });

  it('compares the same topic with the year before, and lists that year top three', () => {
    const stats = topicStats(
      [
        t(['ia']),
        t(['ia']),
        t(['ia']),
        t(['testing']),
        t(['herramientas'], '2025-06-01'),
        t(['herramientas'], '2025-06-02'),
        t(['ia'], '2025-06-03'),
        t(['otro'], '2025-06-04'),
      ],
      2026,
    );
    expect(stats.winner?.name).toBe('ia');
    expect(stats.currentPercent).toBe(75);
    expect(stats.previous).toEqual({
      year: 2025,
      percent: 25, // ia in 1 of 4
      top3: [
        { name: 'herramientas', count: 2 },
        { name: 'ia', count: 1 },
        { name: 'otro', count: 1 },
      ],
    });
  });

  it('shows the same topic at 0% when the year before never talked about it', () => {
    const stats = topicStats([t(['ia']), t(['otro'], '2025-01-01')], 2026);
    expect(stats.previous).toMatchObject({ year: 2025, percent: 0 });
  });

  it('lists fewer than three when the year before has fewer', () => {
    const stats = topicStats([t(['ia']), t(['ia'], '2025-01-01')], 2026);
    expect(stats.previous?.top3).toEqual([{ name: 'ia', count: 1 }]);
  });

  it('has no comparison when the year before has no consejos', () => {
    expect(topicStats([t(['ia'])], 2026).previous).toBeNull();
  });

  it('has no winner for a year without consejos', () => {
    expect(topicStats([t(['ia'])], 2031)).toMatchObject({
      total: 0,
      topicCount: 0,
      winner: null,
      currentPercent: 0,
      top10: [],
      top3: [],
      previous: null,
    });
  });
});

describe('handWrittenCount', () => {
  it('counts the ones published in the year, in Argentine time', () => {
    const advice = [
      { createdAt: new Date('2026-05-01T12:00:00Z') },
      { createdAt: '2026-12-31T20:00:00Z' },
      { createdAt: new Date('2027-01-01T01:00:00Z') }, // still 31 December in Argentina
      { createdAt: new Date('2025-12-31T12:00:00Z') },
    ];
    expect(handWrittenCount(advice, 2026)).toBe(3);
    expect(handWrittenCount(advice, 2025)).toBe(1);
    expect(handWrittenCount([], 2026)).toBe(0);
  });
});

describe('pickFortunes', () => {
  const entry = (
    id: string,
    createdAt: string,
    content = 'consejo corto',
    source: unknown = null,
  ) =>
    ({ id, createdAt, content, author: { name: `autor-${id}` }, source }) satisfies FortuneSource;

  const list = [
    entry('a', '2026-09-01T12:00:00.000Z', 'uno', { title: 't' }),
    entry('b', '2026-08-01T12:00:00.000Z', 'dos'),
    entry('c', '2026-07-01T12:00:00.000Z', 'tres', { title: 't' }),
    entry('d', '2025-07-01T12:00:00.000Z', 'de otro año'),
    entry('e', '2026-06-01T12:00:00.000Z', 'x'.repeat(201)),
    entry('f', '2026-05-01T12:00:00.000Z', 'y'.repeat(200)),
  ];

  it('picks two consecutive consejos of the year that are short enough, moving with the day', () => {
    // Pool: a, b, c, f (d is from another year, e is 201 characters).
    expect(pickFortunes(list, 2026, 0).map(({ content }) => content.slice(0, 3))).toEqual([
      'uno',
      'dos',
    ]);
    expect(pickFortunes(list, 2026, 1).map(({ content }) => content.slice(0, 3))).toEqual([
      'dos',
      'tre',
    ]);
    expect(pickFortunes(list, 2026, 3).map(({ content }) => content.slice(0, 3))).toEqual([
      'yyy',
      'uno',
    ]);
    expect(pickFortunes(list, 2026, 4)).toEqual(pickFortunes(list, 2026, 0));
  });

  it('gives the hash, the author and whether it was extracted', () => {
    const [first, second] = pickFortunes(list, 2026, 0);
    expect(first).toMatchObject({ author: 'autor-a', auto: true, content: 'uno' });
    expect(first.hash).toMatch(/^[0-9a-f]{7}$/);
    expect(second).toMatchObject({ author: 'autor-b', auto: false });
  });

  it('gives only one when it is the only one, and none when there are none', () => {
    expect(pickFortunes([entry('a', '2026-01-01T12:00:00.000Z')], 2026, 5)).toHaveLength(1);
    expect(pickFortunes(list, 2031, 5)).toEqual([]);
    expect(pickFortunes([], 2026, 5)).toEqual([]);
  });
});
