import type { OpinionRow } from './opinions';
import type { WrappedInput } from './screens';

// A year with something in each of the twelve screens, for the tests of the screens and of
// their images.

export const opinionRows: OpinionRow[] = [{ name: 'Codex', stances: ['positiva', 'mixta'] }];

export const wrappedInput = (overrides: Partial<WrappedInput> = {}): WrappedInput => ({
  year: 2031,
  cutoff: '2031-10-02',
  events: {
    count: 2,
    photos: 5,
    rows: [{ title: 'Meetup Nº 010', place: 'Sede', date: '20 feb', photos: '5 fotos' }],
    more: 0,
  },
  mostAttended: {
    id: 'e1',
    coverPhotoId: null,
    flyerUrl: '/flyer.webp',
    name: 'Gran evento',
    date: '5 jun',
    place: 'UTN-FRT',
    registrations: 206,
    photos: 14,
  },
  coverUrl: 'https://cdn.test/cover.webp',
  talks: {
    count: 2,
    speakers: 2,
    events: 1,
    groups: [
      {
        title: 'Meetup · Sede',
        date: '20 feb',
        talks: [{ title: 'Charla', speakers: 'Ana' }],
      },
    ],
    more: 0,
  },
  conversations: {
    count: 10,
    voices: 4,
    days: 6,
    byMonth: [0, 3, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0],
    peak: { month: 9, count: 7 },
    firstMonth: 1,
    lastMonth: 9,
    busiest: [{ title: 'La más concurrida', voices: 4 }],
  },
  topics: {
    total: 8,
    topicCount: 2,
    top10: [
      { name: 'ia', count: 5 },
      { name: 'testing', count: 3 },
    ],
    winner: { name: 'ia', count: 5 },
    currentPercent: 63,
    top3: [
      { name: 'ia', count: 5 },
      { name: 'testing', count: 3 },
    ],
    previous: { year: 2030, percent: 25, top3: [{ name: 'ia', count: 1 }] },
  },
  opinions: {
    count: 6,
    technologies: 2,
    byStance: { positiva: 3, mixta: 2, negativa: 1 },
    mostDiscussed: { names: ['Codex', 'Grok'], count: 3, rows: [...opinionRows] },
    bestReceived: {
      name: 'Codex',
      favor: 3,
      mixed: 1,
      against: 0,
      total: 4,
      rows: [...opinionRows],
    },
    mostDivided: { name: 'Grok', favor: 0, mixed: 2, against: 0, total: 2, rows: [...opinionRows] },
    newThisYear: ['Codex', 'Grok'],
  },
  links: {
    links: 9,
    sites: 3,
    repos: 1,
    withLink: 4,
    conversations: 10,
    topSites: [{ site: 'github.com', count: 5 }],
    byMonth: [0, 4, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0],
    peak: { month: 8, count: 5 },
  },
  consejos: {
    count: 8,
    authors: 3,
    days: 5,
    conversationsUntilCutoff: 10,
    withConsejo: 6,
    outOfTen: 6,
  },
  handWritten: 2,
  fortunes: [{ hash: 'abc1234', content: 'Un consejo', author: 'Ana', auto: true }],
  accounts: { newAccounts: 30, total: 100, provinces: 4 },
  repo: {
    commits: 50,
    mergedPrs: 5,
    contributors: 2,
    weekly: [1, 0, 3],
    stars: 7,
    forks: 1,
    language: '90,0% TypeScript',
    lines: '1.000',
  },
  ...overrides,
});
