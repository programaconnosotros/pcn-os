// Days are counted in the community's own time zone, so an evening change isn't drawn on tomorrow.
// Without dependencies, so client components and component tests can use it.
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
});

/** The community's day (YYYY-MM-DD) at `date`, today by default. */
export const communityDay = (date: Date = new Date()) => dayFormatter.format(date);
