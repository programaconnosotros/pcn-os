import { WRAPPED_TIME_ZONE } from './year';

/** `3 fotos`, `1 foto`: the count with its word, as the event pages write it. */
export const plural = (count: number, singular: string, pluralForm: string) =>
  `${count} ${count === 1 ? singular : pluralForm}`;

/** Just the word that goes with a count: `foto` for 1, `fotos` for anything else. */
export const pluralWord = (count: number, singular: string, pluralForm: string) =>
  count === 1 ? singular : pluralForm;

const longMonth = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' });

/** `octubre` for index 9 (months run 0 to 11). */
export const monthLong = (index: number) => longMonth.format(new Date(Date.UTC(2000, index, 15)));
/** `oct`: three letters, so September is `sep` like the rest of the year. */
export const monthShort = (index: number) => monthLong(index).slice(0, 3);
/** `o` for October. */
export const monthInitial = (index: number) => monthLong(index).slice(0, 1);

const shortDateFormat = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'numeric',
  timeZone: WRAPPED_TIME_ZONE,
});

/** `20 feb`: an instant as a day and three-letter month, in the site's time zone. */
export const shortDate = (date: Date) => {
  const parts = shortDateFormat.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')!.value;
  const month = Number(parts.find((part) => part.type === 'month')!.value);
  return `${day} ${monthShort(month - 1)}`;
};

const dayMonthFormat = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** `2 de octubre` from a `YYYY-MM-DD` date of the data files. */
export const dayMonth = (isoDate: string) =>
  dayMonthFormat.format(new Date(`${isoDate}T12:00:00Z`));

const listFormat = new Intl.ListFormat('es', { type: 'conjunction' });

/** `A`, `A y B`, `A, B y C`. */
export const joinNames = (names: string[]) => listFormat.format(names);

const linesFormat = new Intl.NumberFormat('es-AR');
const percentFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** `266.515`: a count with the Argentine thousands separator. */
export const formatLines = (count: number) => linesFormat.format(count);

/** `98,5`: a percentage with one decimal. */
export const formatPercent1 = (percent: number) => percentFormat.format(percent);

export type TitleSize = 'xl' | 'lg' | 'md' | 'sm';

/**
 * How big a title that has to fit a narrow column is set, by steps on its length like the title
 * of the Open Graph card (src/lib/og/terminal-card.tsx): a long title, or one with a long word,
 * gets a smaller letter so no word has to be cut. The thresholds are what fits a line of the
 * "más convocante" column at each size in a monospaced face.
 */
export const titleSize = (title: string): TitleSize => {
  const longestWord = Math.max(0, ...title.split(/\s+/).map((word) => word.length));
  if (longestWord <= 11 && title.length <= 32) return 'xl';
  if (longestWord <= 14 && title.length <= 60) return 'lg';
  if (longestWord <= 19) return 'md';
  return 'sm';
};

/** `part` as a whole percentage of `total`; 0 when there is no total. */
export const roundPercent = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;
