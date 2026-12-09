import type { Stance } from '@/data/opiniones-tecnologia';

// What the group thought of the technologies in one year, and the cards that tell it. Takes the
// timelines as a parameter (the whole history, so it can tell which technologies are new).

export type OpinionTimelineInput = {
  name: string;
  /** Every opinion ever, in any order. */
  opinions: { date: string; stance: Stance }[];
};

/** `MCP (Model Context Protocol)` is shown as `MCP`. */
export const shortName = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, '');

export type OpinionRow = { name: string; stances: Stance[] };

type Tally = { favor: number; mixed: number; against: number; total: number };

export type OpinionStats = {
  count: number;
  /** Technologies with at least one opinion in the year. */
  technologies: number;
  byStance: Record<Stance, number>;
  /** The most talked about; all of them when they tie. */
  mostDiscussed: { names: string[]; count: number; rows: OpinionRow[] } | null;
  /** The most opinions in favor; a tie goes to fewer against, then more opinions, then file order. */
  bestReceived: ({ name: string; rows: OpinionRow[] } & Tally) | null;
  /** The most "dividido"; a tie goes to the larger share, then file order. */
  mostDivided: ({ name: string; rows: OpinionRow[] } & Tally) | null;
  /** Technologies whose first opinion ever is in the year, in file order. */
  newThisYear: string[];
};

const tallyOf = (stances: Stance[]): Tally => ({
  favor: stances.filter((stance) => stance === 'positiva').length,
  mixed: stances.filter((stance) => stance === 'mixta').length,
  against: stances.filter((stance) => stance === 'negativa').length,
  total: stances.length,
});

/** The candidate that wins `compare` (negative means first); the earlier one wins a full tie. */
const best = <T>(items: T[], compare: (_a: T, _b: T) => number) =>
  items.reduce<T | null>(
    (winner, item) => (!winner || compare(item, winner) < 0 ? item : winner),
    null,
  );

export const opinionStats = (timelines: OpinionTimelineInput[], year: number): OpinionStats => {
  const prefix = `${year}-`;
  const ofYear = timelines
    .map(({ name, opinions }) => ({
      name: shortName(name),
      stances: [...opinions]
        .sort((a, b) => a.date.localeCompare(b.date))
        .filter(({ date }) => date.startsWith(prefix))
        .map(({ stance }) => stance),
    }))
    .filter(({ stances }) => stances.length > 0)
    .map((tech) => ({ ...tech, ...tallyOf(tech.stances) }));

  const all = ofYear.flatMap(({ stances }) => stances);
  const overall = tallyOf(all);
  const rowOf = ({ name, stances }: { name: string; stances: Stance[] }): OpinionRow => ({
    name,
    stances,
  });

  const maxTotal = Math.max(0, ...ofYear.map(({ total }) => total));
  const discussed = ofYear.filter(({ total }) => total === maxTotal);

  const received = best(
    ofYear,
    (a, b) => b.favor - a.favor || a.against - b.against || b.total - a.total,
  );
  const divided = best(
    ofYear,
    (a, b) => b.mixed - a.mixed || b.mixed / b.total - a.mixed / a.total,
  );

  return {
    count: all.length,
    technologies: ofYear.length,
    byStance: { positiva: overall.favor, mixta: overall.mixed, negativa: overall.against },
    mostDiscussed:
      discussed.length > 0
        ? {
            names: discussed.map(({ name }) => name),
            count: maxTotal,
            rows: discussed.map(rowOf),
          }
        : null,
    bestReceived: received && received.favor > 0 ? { ...received, rows: [rowOf(received)] } : null,
    mostDivided: divided && divided.mixed > 0 ? { ...divided, rows: [rowOf(divided)] } : null,
    newThisYear: timelines
      .filter(({ opinions }) => {
        const first = opinions.map(({ date }) => date).sort()[0];
        return first !== undefined && first.startsWith(prefix);
      })
      .map(({ name }) => shortName(name)),
  };
};
