import {
  eventPlace,
  eventStats,
  mostAttended,
  talkStats,
  type WrappedEventInput,
  type WrappedTalkInput,
} from './events';

const event = (
  id: string,
  isoDay: string,
  overrides: Partial<WrappedEventInput> = {},
  registrations = 0,
  galleryItems = 0,
): WrappedEventInput => ({
  id,
  name: `Evento ${id}`,
  date: new Date(`${isoDay}T20:00:00Z`),
  isOnline: false,
  placeName: 'Sede',
  city: 'Tucumán',
  coverPhotoId: null,
  flyerImages: [],
  _count: { registrations, galleryItems },
  ...overrides,
});

describe('eventPlace', () => {
  it('is online, the venue, the city or nothing', () => {
    expect(eventPlace({ isOnline: true, placeName: 'Sede', city: 'Tucumán' })).toBe('online');
    expect(eventPlace({ isOnline: false, placeName: 'Sede', city: 'Tucumán' })).toBe('Sede');
    expect(eventPlace({ isOnline: false, placeName: null, city: 'Tucumán' })).toBe('Tucumán');
    expect(eventPlace({ isOnline: false, placeName: null, city: null })).toBeNull();
    expect(eventPlace({ isOnline: false, placeName: '', city: null })).toBeNull();
  });
});

describe('eventStats', () => {
  // Newest first, as fetchEvents returns them; one event of 2025 and one of 2027 around the year.
  const all = [
    event('e5', '2027-02-01'),
    event('e4', '2026-12-20', { placeName: null, city: null }, 3, 0),
    event('e3', '2026-06-05', { isOnline: true }, 40, 14),
    event('e2', '2026-02-20', {}, 10, 1),
    event('e1', '2025-11-11', {}, 5, 9),
  ];

  it('counts the events of the year, past or not, and their photos', () => {
    const stats = eventStats(all, 2026);
    expect(stats.count).toBe(3);
    expect(stats.photos).toBe(15);
  });

  it('lists them oldest first with the catalog number over all the events', () => {
    const { rows } = eventStats(all, 2026);
    expect(rows.map(({ title }) => title)).toEqual([
      'Evento e2 Nº 002',
      'Evento e3 Nº 003',
      'Evento e4 Nº 004',
    ]);
  });

  it('writes the place, the short date and the photos, leaving out what is missing', () => {
    const { rows } = eventStats(all, 2026);
    expect(rows[0]).toEqual({
      title: 'Evento e2 Nº 002',
      place: 'Sede',
      date: '20 feb',
      photos: '1 foto',
    });
    expect(rows[1]).toMatchObject({ place: 'online', date: '5 jun', photos: '14 fotos' });
    expect(rows[2]).toMatchObject({ place: null, photos: null });
  });

  it('numbers the same whatever order the list comes in', () => {
    const shuffled = [all[2], all[0], all[4], all[1], all[3]];
    expect(eventStats(shuffled, 2026).rows.map(({ title }) => title)).toEqual(
      eventStats(all, 2026).rows.map(({ title }) => title),
    );
  });

  it('shows twelve rows and says how many are left', () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      event(`m${i}`, `2026-${String((i % 12) + 1).padStart(2, '0')}-${i < 12 ? '10' : '20'}`),
    );
    const stats = eventStats(many, 2026);
    expect(stats.count).toBe(15);
    expect(stats.rows).toHaveLength(12);
    expect(stats.more).toBe(3);
  });

  it('puts an event in the year it falls on in Argentina', () => {
    // 01:00Z on 1 January is still 31 December in Argentina.
    const newYear = event('ny', '2027-01-01', { date: new Date('2027-01-01T01:00:00Z') });
    expect(eventStats([newYear], 2026).count).toBe(1);
    expect(eventStats([newYear], 2027).count).toBe(0);
  });

  it('is empty for a year without events', () => {
    expect(eventStats(all, 2031)).toEqual({ count: 0, photos: 0, rows: [], more: 0 });
  });
});

describe('mostAttended', () => {
  it('is the event of the year with the most active registrations', () => {
    const all = [
      event(
        'a',
        '2026-06-05',
        { coverPhotoId: 'cover', flyerImages: ['/f1.webp', '/f2.webp'] },
        206,
        14,
      ),
      event('b', '2026-03-01', {}, 50),
      event('c', '2025-03-01', {}, 999),
    ];
    expect(mostAttended(all, 2026)).toEqual({
      id: 'a',
      coverPhotoId: 'cover',
      flyerUrl: '/f1.webp',
      name: 'Evento a',
      date: '5 jun',
      place: 'Sede',
      registrations: 206,
      photos: 14,
    });
  });

  it('has no flyer when the event has none', () => {
    expect(mostAttended([event('a', '2026-06-05', {}, 3)], 2026)?.flyerUrl).toBeNull();
  });

  it('takes the newest on a tie', () => {
    const all = [event('old', '2026-02-01', {}, 30), event('new', '2026-09-01', {}, 30)];
    expect(mostAttended(all, 2026)?.id).toBe('new');
  });

  it('is null when no event of the year has registrations', () => {
    expect(
      mostAttended([event('a', '2026-02-01', {}, 0), event('b', '2025-02-01', {}, 9)], 2026),
    ).toBeNull();
    expect(mostAttended([], 2026)).toBeNull();
  });
});

const talk = (
  title: string,
  overrides: Partial<WrappedTalkInput> = {},
  speakers: string[] = ['Ana'],
): WrappedTalkInput => ({
  title,
  order: 0,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  event: null,
  manualEventTitle: null,
  manualEventDate: null,
  manualEventLocation: null,
  speakers: speakers.map((speakerName) => ({ speakerName })),
  ...overrides,
});

const at = (id: string, name: string, isoDay: string, place = 'Sede') => ({
  id,
  name,
  date: new Date(`${isoDay}T20:00:00Z`),
  isOnline: false,
  placeName: place,
  city: null,
});

describe('talkStats', () => {
  const meetup = at('m1', 'Meetup', '2026-02-20');
  const cowork = at('m2', 'Zero to Agent', '2026-04-30', 'Once57');
  const talks = [
    talk('T3 del meetup', { event: meetup, order: 2 }, ['Beto']),
    talk('T1 del meetup', { event: meetup, order: 1 }, ['Ana', 'Beto']),
    talk('T cowork', { event: cowork }, ['Cami']),
    talk(
      'T manual',
      {
        manualEventTitle: 'Charla suelta',
        manualEventDate: new Date('2026-05-02T15:00:00Z'),
        manualEventLocation: 'Casa',
      },
      ['Ana'],
    ),
    talk('T de 2025', { event: at('old', 'Viejo', '2025-05-01') }, ['Zoe']),
    talk('T sin fecha', {}, ['Yoli']),
  ];

  it('counts talks, distinct speakers and distinct events (a manual one is its own)', () => {
    const stats = talkStats(talks, 2026);
    expect(stats.count).toBe(4);
    expect(stats.speakers).toBe(3); // Ana, Beto, Cami
    expect(stats.events).toBe(3);
  });

  it('groups them by event in the order they happened, each with its talks in running order', () => {
    const { groups } = talkStats(talks, 2026);
    expect(groups.map(({ title, date }) => [title, date])).toEqual([
      ['Meetup · Sede', '20 feb'],
      ['Zero to Agent · Once57', '30 abr'],
      ['Charla suelta · Casa', '2 may'],
    ]);
    expect(groups[0].talks).toEqual([
      { title: 'T1 del meetup', speakers: 'Ana, Beto' },
      { title: 'T3 del meetup', speakers: 'Beto' },
    ]);
  });

  it('leaves out the place of an event that has none', () => {
    const noPlace = { ...at('x', 'Sin lugar', '2026-03-03'), placeName: null };
    expect(talkStats([talk('t', { event: noPlace })], 2026).groups[0].title).toBe('Sin lugar');
  });

  it('shows seven talks and says how many are left', () => {
    const many = Array.from({ length: 10 }, (_, i) => talk(`t${i}`, { event: meetup, order: i }));
    const stats = talkStats(many, 2026);
    expect(stats.count).toBe(10);
    expect(stats.groups.flatMap(({ talks: rows }) => rows)).toHaveLength(7);
    expect(stats.more).toBe(3);
  });

  it('is empty for a year without talks', () => {
    expect(talkStats(talks, 2031)).toEqual({
      count: 0,
      speakers: 0,
      events: 0,
      groups: [],
      more: 0,
    });
  });
});
