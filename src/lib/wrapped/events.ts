import { plural, shortDate } from './format';
import { yearIn } from './year';

// The events and talks of one year, from the rows the site already reads. Takes minimal shapes
// (never a Prisma row), so nothing but what is derived here can reach the page.

export type WrappedEventInput = {
  id: string;
  name: string;
  date: Date;
  isOnline: boolean;
  placeName: string | null;
  city: string | null;
  coverPhotoId: string | null;
  flyerImages: string[];
  _count: { registrations: number; galleryItems: number };
};

export type WrappedTalkInput = {
  title: string;
  order: number;
  createdAt: Date;
  event: {
    id: string;
    name: string;
    date: Date;
    isOnline: boolean;
    placeName: string | null;
    city: string | null;
  } | null;
  manualEventTitle: string | null;
  manualEventDate: Date | null;
  manualEventLocation: string | null;
  speakers: { speakerName: string }[];
};

/** Where an event happens, as the catalog plaque writes it: `online`, the venue or the city. */
export const eventPlace = (event: Pick<WrappedEventInput, 'isOnline' | 'placeName' | 'city'>) =>
  (event.isOnline ? 'online' : (event.placeName ?? event.city)) || null;

/** Newest first, like `fetchEvents` returns them. */
const newestFirst = <T extends { date: Date }>(events: T[]) =>
  [...events].sort((a, b) => b.date.getTime() - a.date.getTime());

export const EVENT_ROWS_COUNT = 12;
export const TALK_ROWS_COUNT = 7;

export type EventRow = {
  /** The name followed by its catalog number, `Meetup Nº 010`. */
  title: string;
  place: string | null;
  date: string;
  /** `7 fotos`, or null when the event has none. */
  photos: string | null;
};

export type EventStats = {
  count: number;
  photos: number;
  rows: EventRow[];
  /** Events past the rows shown. */
  more: number;
};

export const eventStats = (allEvents: WrappedEventInput[], year: number): EventStats => {
  const events = newestFirst(allEvents);
  // Every event has its number in the order it happened (the first is Nº 001), counted over all
  // of them and not only over the year's, as the events page does.
  const catalogNumber = new Map(events.map((event, index) => [event.id, events.length - index]));
  const inYear = events.filter(({ date }) => yearIn(date) === year).reverse();

  return {
    count: inYear.length,
    photos: inYear.reduce((sum, { _count }) => sum + _count.galleryItems, 0),
    rows: inYear.slice(0, EVENT_ROWS_COUNT).map((event) => ({
      title: `${event.name} Nº ${String(catalogNumber.get(event.id)).padStart(3, '0')}`,
      place: eventPlace(event),
      date: shortDate(event.date),
      photos:
        event._count.galleryItems > 0 ? plural(event._count.galleryItems, 'foto', 'fotos') : null,
    })),
    more: Math.max(0, inYear.length - EVENT_ROWS_COUNT),
  };
};

export type MostAttended = {
  id: string;
  coverPhotoId: string | null;
  /** Its flyer, shown when the event has no cover photo. */
  flyerUrl: string | null;
  name: string;
  date: string;
  place: string | null;
  registrations: number;
  photos: number;
};

/** The event of the year with the most active registrations (the newest on a tie), if any has. */
export const mostAttended = (allEvents: WrappedEventInput[], year: number): MostAttended | null => {
  const winner = newestFirst(allEvents)
    .filter(({ date, _count }) => yearIn(date) === year && _count.registrations > 0)
    // Newest first, and only a strictly larger count dethrones: a tie stays with the newest.
    .reduce<WrappedEventInput | null>(
      (top, event) => (!top || event._count.registrations > top._count.registrations ? event : top),
      null,
    );
  if (!winner) return null;
  return {
    id: winner.id,
    coverPhotoId: winner.coverPhotoId,
    flyerUrl: winner.flyerImages[0] ?? null,
    name: winner.name,
    date: shortDate(winner.date),
    place: eventPlace(winner),
    registrations: winner._count.registrations,
    photos: winner._count.galleryItems,
  };
};

export type TalkRow = { title: string; speakers: string };

export type TalkGroup = {
  /** `Meetup · Once57 Cowork`: the event and where it was. */
  title: string;
  date: string;
  talks: TalkRow[];
};

export type TalkStats = {
  count: number;
  /** Distinct people who spoke. */
  speakers: number;
  /** Distinct events (a manual one counts as its own). */
  events: number;
  groups: TalkGroup[];
  /** Talks past the ones shown. */
  more: number;
};

type TalkInYear = {
  key: string;
  name: string;
  place: string | null;
  date: Date;
  talk: WrappedTalkInput;
};

const talkEvent = (talk: WrappedTalkInput): Omit<TalkInYear, 'talk'> | null => {
  if (talk.event) {
    const { id, name, date } = talk.event;
    return { key: `event:${id}`, name, place: eventPlace(talk.event), date };
  }
  if (talk.manualEventDate) {
    const name = talk.manualEventTitle ?? '';
    return {
      key: `manual:${name}|${talk.manualEventDate.toISOString()}`,
      name,
      place: talk.manualEventLocation || null,
      date: talk.manualEventDate,
    };
  }
  return null;
};

export const talkStats = (talks: WrappedTalkInput[], year: number): TalkStats => {
  const inYear = talks.flatMap((talk): TalkInYear[] => {
    const event = talkEvent(talk);
    return event && yearIn(event.date) === year ? [{ ...event, talk }] : [];
  });

  // Events in the order they happened, and inside each its talks in their running order.
  const ordered = [...inYear].sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      a.key.localeCompare(b.key) ||
      a.talk.order - b.talk.order ||
      a.talk.createdAt.getTime() - b.talk.createdAt.getTime(),
  );

  const groups: (TalkGroup & { key: string })[] = [];
  let shown = 0;
  for (const { key, name, place, date, talk } of ordered) {
    if (shown >= TALK_ROWS_COUNT) break;
    shown += 1;
    let group = groups.find((candidate) => candidate.key === key);
    if (!group) {
      group = {
        key,
        title: [name, place].filter(Boolean).join(' · '),
        date: shortDate(date),
        talks: [],
      };
      groups.push(group);
    }
    group.talks.push({
      title: talk.title,
      speakers: talk.speakers.map(({ speakerName }) => speakerName).join(', '),
    });
  }

  return {
    count: inYear.length,
    speakers: new Set(
      inYear.flatMap(({ talk }) => talk.speakers.map(({ speakerName }) => speakerName)),
    ).size,
    events: new Set(inYear.map(({ key }) => key)).size,
    groups: groups.map(({ title, date, talks: rows }) => ({ title, date, talks: rows })),
    more: Math.max(0, inYear.length - shown),
  };
};
