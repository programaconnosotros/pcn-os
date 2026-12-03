// What the WhatsApp conversations of one year add up to: how many, how many voices and days, and
// how they spread over the months. Takes the data as a parameter, so it reads no file itself.

export type ConversationInput = {
  title: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** Community members named in the summary. */
  participants: string[];
  /** Links shared in the thread. */
  links?: string[];
};

/** The conversations whose date falls in `year`. */
export const conversationsOf = <T extends Pick<ConversationInput, 'date'>>(
  conversations: T[],
  year: number,
) => conversations.filter(({ date }) => date.startsWith(`${year}-`));

/** The month (0 to 11) of a `YYYY-MM-DD` date. */
export const monthOfDate = (date: string) => Number(date.slice(5, 7)) - 1;

/** The count of each month (always twelve) and the month with the most, the first on a tie. */
export const byMonthOf = (dates: string[]) => {
  const months = Array.from({ length: 12 }, () => 0);
  for (const date of dates) months[monthOfDate(date)] += 1;
  const max = Math.max(...months);
  return { months, peak: max > 0 ? { month: months.indexOf(max), count: max } : null };
};

export const BUSIEST_COUNT = 5;

export type ConversationStats = {
  count: number;
  /** Distinct members named across the year. */
  voices: number;
  /** Distinct dates with at least one conversation. */
  days: number;
  byMonth: number[];
  peak: { month: number; count: number } | null;
  /** First and last month (0 to 11) with conversations, or null for a year without any. */
  firstMonth: number | null;
  lastMonth: number | null;
  /** The ones with the most voices (a tie goes to the newest). */
  busiest: { title: string; voices: number }[];
};

export const conversationStats = (
  conversations: ConversationInput[],
  year: number,
): ConversationStats => {
  const inYear = conversationsOf(conversations, year);
  const { months, peak } = byMonthOf(inYear.map(({ date }) => date));
  const withData = months.flatMap((count, month) => (count > 0 ? [month] : []));

  const busiest = [...inYear]
    .sort((a, b) => b.participants.length - a.participants.length || b.date.localeCompare(a.date))
    .slice(0, BUSIEST_COUNT)
    .map(({ title, participants }) => ({ title, voices: participants.length }));

  return {
    count: inYear.length,
    voices: new Set(inYear.flatMap(({ participants }) => participants)).size,
    days: new Set(inYear.map(({ date }) => date)).size,
    byMonth: months,
    peak,
    firstMonth: withData[0] ?? null,
    lastMonth: withData.at(-1) ?? null,
    busiest,
  };
};
