import { conversationStats, type ConversationInput } from './conversations';

const conv = (date: string, participants: string[], title = `c-${date}-${participants.length}`) =>
  ({ title, date, participants }) satisfies ConversationInput;

describe('conversationStats', () => {
  const data: ConversationInput[] = [
    conv('2025-12-31', ['Ana', 'Beto', 'Cami']), // another year: left out
    conv('2026-03-02', ['Ana', 'Beto'], 'a'),
    conv('2026-03-02', ['Beto'], 'b'), // same day as the one before
    conv('2026-03-15', ['Cami', 'Dani', 'Eli'], 'c'),
    conv('2026-05-01', ['Ana', 'Dani', 'Eli'], 'd'),
    conv('2026-05-20', [], 'e'),
  ];

  it('counts conversations, distinct voices and distinct days of the year', () => {
    const stats = conversationStats(data, 2026);
    expect(stats.count).toBe(5);
    expect(stats.voices).toBe(5);
    expect(stats.days).toBe(4);
  });

  it('spreads them over twelve months and marks the peak', () => {
    const stats = conversationStats(data, 2026);
    expect(stats.byMonth).toEqual([0, 0, 3, 0, 2, 0, 0, 0, 0, 0, 0, 0]);
    expect(stats.peak).toEqual({ month: 2, count: 3 });
    expect(stats.firstMonth).toBe(2);
    expect(stats.lastMonth).toBe(4);
  });

  it('takes the first month on a tie for the peak', () => {
    const stats = conversationStats([conv('2026-02-01', ['A']), conv('2026-07-01', ['A'])], 2026);
    expect(stats.peak).toEqual({ month: 1, count: 1 });
  });

  it('ranks the most crowded by voices, and the newest first on a tie', () => {
    const stats = conversationStats(data, 2026);
    expect(stats.busiest.map(({ title, voices }) => [title, voices])).toEqual([
      ['d', 3], // same voices as `c` but newer
      ['c', 3],
      ['a', 2],
      ['b', 1],
      ['e', 0],
    ]);
  });

  it('keeps only five of the most crowded', () => {
    const many = Array.from({ length: 8 }, (_, i) => conv('2026-04-01', ['A'], `t${i}`));
    expect(conversationStats(many, 2026).busiest).toHaveLength(5);
  });

  it('is all zeros for a year with no conversations', () => {
    const stats = conversationStats(data, 2027);
    expect(stats).toMatchObject({ count: 0, voices: 0, days: 0, peak: null, busiest: [] });
    expect(stats.byMonth).toEqual(Array.from({ length: 12 }, () => 0));
    expect(stats.firstMonth).toBeNull();
    expect(stats.lastMonth).toBeNull();
  });
});
