import { consejoHash } from '@/components/advice/consejo-utils';
import { conversationsOf, type ConversationInput } from './conversations';
import { roundPercent } from './format';
import { yearIn } from './year';

// What the consejos of one year add up to, and the two the wrapped quotes. The extracted ones
// (src/data/consejos-extraidos) carry the numbers; the published ones only add "escritos a mano"
// and the pool the quotes come from.

export type ConsejoInput = {
  member: string;
  tags: string[];
  /** Date of the conversation it came from, `YYYY-MM-DD`. */
  date: string;
  /** Title of that conversation. */
  title: string;
};

const consejosOf = (consejos: ConsejoInput[], year: number) =>
  consejos.filter(({ date }) => date.startsWith(`${year}-`));

/**
 * The date after which the consejos stop (the last one of the year), or null when there is
 * nothing to cut: the year has no consejos, or the last one is from the same day as the last
 * conversation or later.
 */
export const consejoCutoff = (
  consejos: ConsejoInput[],
  conversations: ConversationInput[],
  year: number,
): string | null => {
  const last = consejosOf(consejos, year)
    .map(({ date }) => date)
    .sort()
    .at(-1);
  if (!last) return null;
  const lastConversation = conversationsOf(conversations, year)
    .map(({ date }) => date)
    .sort()
    .at(-1);
  return lastConversation && last >= lastConversation ? null : last;
};

export type ConsejoStats = {
  count: number;
  /** Distinct members who gave one. */
  authors: number;
  /** Distinct dates with a consejo. */
  days: number;
  /** Conversations of the year up to the cutoff (all of them without one). */
  conversationsUntilCutoff: number;
  /** Distinct conversations that gave at least one consejo. */
  withConsejo: number;
  /** `withConsejo` out of every ten conversations until the cutoff. */
  outOfTen: number;
};

export const consejoStats = (
  consejos: ConsejoInput[],
  conversations: ConversationInput[],
  year: number,
  cutoff: string | null,
): ConsejoStats => {
  const inYear = consejosOf(consejos, year);
  const until = conversationsOf(conversations, year).filter(
    ({ date }) => cutoff === null || date <= cutoff,
  );
  const withConsejo = new Set(inYear.map(({ date, title }) => `${date}\n${title}`)).size;

  return {
    count: inYear.length,
    authors: new Set(inYear.map(({ member }) => member)).size,
    days: new Set(inYear.map(({ date }) => date)).size,
    conversationsUntilCutoff: until.length,
    withConsejo,
    outOfTen: until.length > 0 ? Math.round((withConsejo / until.length) * 10) : 0,
  };
};

export type TopicCount = { name: string; count: number };

const topicCounts = (consejos: ConsejoInput[]): TopicCount[] => {
  const counts = new Map<string, number>();
  for (const { tags } of consejos) {
    for (const tag of new Set(tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  // Stable sort: topics with the same count stay in order of first appearance.
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
};

export const TOP_TOPICS_COUNT = 10;
export const TOP_THREE_COUNT = 3;

export type TopicStats = {
  /** Consejos of the year. */
  total: number;
  topicCount: number;
  top10: TopicCount[];
  winner: TopicCount | null;
  /** Share of the year's consejos that talk about the winner, rounded. */
  currentPercent: number;
  top3: TopicCount[];
  /** The same topic one year earlier, or null when that year has no consejos. */
  previous: { year: number; percent: number; top3: TopicCount[] } | null;
};

export const topicStats = (consejos: ConsejoInput[], year: number): TopicStats => {
  const current = consejosOf(consejos, year);
  const ranking = topicCounts(current);
  const winner = ranking[0] ?? null;

  const before = consejosOf(consejos, year - 1);
  const beforeRanking = topicCounts(before);
  const previous =
    winner && before.length > 0
      ? {
          year: year - 1,
          percent: roundPercent(
            beforeRanking.find(({ name }) => name === winner.name)?.count ?? 0,
            before.length,
          ),
          top3: beforeRanking.slice(0, TOP_THREE_COUNT),
        }
      : null;

  return {
    total: current.length,
    topicCount: ranking.length,
    top10: ranking.slice(0, TOP_TOPICS_COUNT),
    winner,
    currentPercent: winner ? roundPercent(winner.count, current.length) : 0,
    top3: ranking.slice(0, TOP_THREE_COUNT),
    previous,
  };
};

/** The consejos published by hand (Advice rows) in `year`. */
export const handWrittenCount = (advice: { createdAt: Date | string }[], year: number) =>
  advice.filter(({ createdAt }) => yearIn(new Date(createdAt)) === year).length;

/** The shape /consejos gives each consejo, down to what a quote needs. */
export type FortuneSource = {
  id: string;
  content: string;
  /** ISO date. */
  createdAt: string;
  author: { name: string };
  /** Set for the ones extracted from a conversation. */
  source: unknown;
};

export type Fortune = { hash: string; content: string; author: string; auto: boolean };

export const FORTUNE_MAX_LENGTH = 200;

/**
 * Two consecutive consejos for the day, from the year's ones short enough to quote. `list` is
 * the one /consejos builds (newest first) and `day` counts days like it does, so the pick moves
 * on every day. One consejo when there is only one, none when there are none.
 */
export const pickFortunes = (list: FortuneSource[], year: number, day: number): Fortune[] => {
  const pool = list.filter(
    ({ createdAt, content }) =>
      yearIn(new Date(createdAt)) === year && content.length <= FORTUNE_MAX_LENGTH,
  );
  if (pool.length === 0) return [];
  const indexes = pool.length === 1 ? [0] : [day % pool.length, (day + 1) % pool.length];
  return indexes.map((index) => {
    const { id, content, author, source } = pool[index];
    return { hash: consejoHash(id), content, author: author.name, auto: source !== null };
  });
};
