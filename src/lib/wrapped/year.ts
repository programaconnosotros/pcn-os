// Which years /wrapped/<año> can show, and which one /wrapped sends you to. The only year written
// in code is the first one: the rule that decides what is a valid address, never shown on screen.

export const FIRST_WRAPPED_YEAR = 2026;

/** The zone the site shows event dates in; the year of an event or a talk is the one in it. */
export const WRAPPED_TIME_ZONE = 'America/Argentina/Buenos_Aires';

const yearFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  timeZone: WRAPPED_TIME_ZONE,
});
const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'numeric',
  timeZone: WRAPPED_TIME_ZONE,
});

/** The calendar year `date` falls in, as the site shows it. */
export const yearIn = (date: Date) => Number(yearFormat.format(date));

/** The month (0 to 11) `date` falls in, as the site shows it. */
export const monthIndexIn = (date: Date) => Number(monthFormat.format(date)) - 1;

/** `value` as a year the wrapped can show (four digits, from the first one to today's), or null. */
export const parseWrappedYear = (value: string, now: Date): number | null => {
  if (!/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= FIRST_WRAPPED_YEAR && year <= yearIn(now) ? year : null;
};

/** December shows the current year; from January to November the one that just ended. */
export const defaultWrappedYear = (now: Date) => {
  const year = yearIn(now);
  const lastClosed = monthIndexIn(now) === 11 ? year : year - 1;
  return Math.max(lastClosed, FIRST_WRAPPED_YEAR);
};

/**
 * Whether the site invites people to the wrapped (the ribbon on the home): only during December of
 * the first year, when it is new. It stops on 1 January and does not come back on later Decembers.
 */
export const isFirstWrappedDecember = (now: Date) =>
  yearIn(now) === FIRST_WRAPPED_YEAR && monthIndexIn(now) === 11;
