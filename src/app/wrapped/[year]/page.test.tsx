import { fireEvent, render, screen } from '@testing-library/react';
import { connection } from 'next/server';
import { trackPageVisit } from '@/actions/analytics/track-page-visit';
import { fetchEvents } from '@/actions/events/fetch-events';
import { fetchPublicTalks } from '@/actions/talks/fetch-public-talks';
import { WrappedStory } from '@/components/wrapped/wrapped-story';
import { getAdminUser } from '@/lib/admin';
import { extractedConsejos } from '@/data/consejos-extraidos';
import { getCommunityStats } from '@/lib/community-stats';
import { listAdvice } from '@/lib/consejos-server';
import { getEventCover } from '@/lib/gallery';
import { visibleExtractedConsejos } from '@/lib/hidden-consejos';
import { getIdentityMap } from '@/lib/identity-links';
import { thrownBy } from '@/test/pages-m-z';
import WrappedPage, { generateMetadata } from './page';

jest.mock('next/server', () => ({ connection: jest.fn() }));
jest.mock('@/actions/events/fetch-events', () => ({ fetchEvents: jest.fn() }));
jest.mock('@/actions/talks/fetch-public-talks', () => ({ fetchPublicTalks: jest.fn() }));
jest.mock('@/actions/analytics/track-page-visit', () => ({ trackPageVisit: jest.fn() }));
jest.mock('@/lib/community-stats', () => ({ getCommunityStats: jest.fn() }));
jest.mock('@/lib/consejos-server', () => ({ listAdvice: jest.fn() }));
jest.mock('@/lib/identity-links', () => ({ getIdentityMap: jest.fn() }));
jest.mock('@/lib/hidden-consejos', () => ({ visibleExtractedConsejos: jest.fn() }));
jest.mock('@/lib/gallery', () => ({ getEventCover: jest.fn() }));
jest.mock('@/lib/admin', () => ({ getAdminUser: jest.fn() }));
// The frame is the real one; this only lets the test read what the page hands to it.
jest.mock('@/components/wrapped/wrapped-story', () => {
  const actual = jest.requireActual('@/components/wrapped/wrapped-story');
  return { WrappedStory: jest.fn((props) => <actual.WrappedStory {...props} />) };
});

// Midday in Argentina on a December day, so the current year is the one of the test.
const NOW = new Date('2026-12-03T15:00:00Z');

const event = (overrides: Record<string, unknown> = {}) => ({
  id: 'event-1',
  name: 'Gran evento',
  date: new Date('2026-06-05T20:00:00Z'),
  isOnline: false,
  placeName: 'UTN-FRT',
  city: 'Tucumán',
  coverPhotoId: 'photo-1',
  flyerImages: ['/flyer.webp'],
  address: 'Calle secreta 123',
  discountCode: 'DESCUENTO-SECRETO',
  _count: { registrations: 12, galleryItems: 3, talks: 1 },
  ...overrides,
});

const talk = {
  id: 'talk-1',
  title: 'Una charla',
  order: 0,
  createdAt: new Date('2026-06-01T00:00:00Z'),
  event: {
    id: 'event-1',
    name: 'Gran evento',
    date: new Date('2026-06-05T20:00:00Z'),
    placeName: 'UTN-FRT',
    city: 'Tucumán',
    isOnline: false,
  },
  manualEventTitle: null,
  manualEventDate: null,
  manualEventLocation: null,
  speakers: [
    {
      speakerName: 'Ana Oradora',
      speakerPhone: '+54 9 381 555 0000',
      jobTitle: 'Puesto secreto',
      enterprise: 'Empresa secreta',
      career: 'Carrera secreta',
      studyPlace: 'Lugar secreto',
    },
  ],
};

const community = {
  members: 100,
  joinedByYear: [{ label: '2026', value: 30 }],
  provinces: [{ label: 'Tucumán', value: 50 }],
};

const params = (year: string) => ({ params: Promise.resolve({ year }) });
const progress = () => screen.getByRole('progressbar');

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.mocked(fetchEvents).mockResolvedValue([event()] as never);
  jest.mocked(fetchPublicTalks).mockResolvedValue([talk] as never);
  jest.mocked(getCommunityStats).mockResolvedValue(community as never);
  jest.mocked(listAdvice).mockResolvedValue([]);
  jest.mocked(getIdentityMap).mockResolvedValue({});
  jest.mocked(visibleExtractedConsejos).mockResolvedValue(extractedConsejos);
  jest.mocked(getAdminUser).mockResolvedValue(null);
  jest.mocked(getEventCover).mockResolvedValue({
    chosenId: 'photo-1',
    covers: [{ fullUrl: 'https://cdn.test/cover.webp' }],
    photos: [],
  } as never);
});

afterEach(() => {
  jest.useRealTimers();
});

const renderPage = async (year = '2026') => render(await WrappedPage(params(year)));

describe('/wrapped/[year]', () => {
  it('starts on the portada of the year and walks through every screen', async () => {
    await renderPage();
    expect(screen.getByText('El 2026 de la comunidad')).toBeInTheDocument();
    expect(progress().children).toHaveLength(12);

    // Without layout in jsdom every click lands on the right side: it goes forward.
    for (let index = 0; index < 11; index++)
      fireEvent.click(progress().parentElement!.parentElement!);
    expect(progress().querySelectorAll('[data-active]')).toHaveLength(12);
    expect(screen.getByRole('button', { name: 'verDeNuevo();' })).toBeInTheDocument();
  });

  it('skips the most attended screen when no event of the year has registrations', async () => {
    jest
      .mocked(fetchEvents)
      .mockResolvedValue([
        event({ _count: { registrations: 0, galleryItems: 3, talks: 1 } }),
      ] as never);
    await renderPage();
    expect(progress().children).toHaveLength(11);
    expect(getEventCover).not.toHaveBeenCalled();
  });

  it('asks for the cover of the most attended event only', async () => {
    jest
      .mocked(fetchEvents)
      .mockResolvedValue([
        event({ id: 'quiet', _count: { registrations: 2, galleryItems: 0, talks: 0 } }),
        event(),
      ] as never);
    await renderPage();
    expect(getEventCover).toHaveBeenCalledWith('event-1', 'photo-1');
  });

  it('shows the live numbers of events, talks and accounts', async () => {
    await renderPage();
    const { screens } = jest.mocked(WrappedStory).mock.calls[0][0];
    const byKind = Object.fromEntries(screens.map((screen) => [screen.kind, screen]));
    expect(byKind.eventos).toMatchObject({ hero: { value: 1 }, photos: { value: 3 } });
    expect(byKind.convocante).toMatchObject({
      name: 'Gran evento',
      stats: [{ value: 12 }, { value: 3 }],
      photoUrl: 'https://cdn.test/cover.webp',
    });
    expect(byKind.charlas).toMatchObject({
      hero: { value: 1 },
      stats: [{ value: 1 }, { value: 1 }],
    });
    expect(byKind.comunidad).toMatchObject({
      hero: { value: 30 },
      stats: [{ value: 100 }, { value: 1 }],
    });
  });

  it('names a speaker with an account as the site shows members, and counts by that name', async () => {
    const member = { id: 'user-1', name: 'juan pérez', image: null };
    jest.mocked(fetchPublicTalks).mockResolvedValue([
      {
        ...talk,
        speakers: [
          { speakerName: 'Juancito P.', user: member },
          { speakerName: 'ana oradora', user: null },
        ],
      },
      {
        ...talk,
        id: 'talk-2',
        title: 'Otra charla',
        order: 1,
        speakers: [{ speakerName: 'J. Pérez', user: member }],
      },
    ] as never);
    await renderPage();
    const { screens } = jest.mocked(WrappedStory).mock.calls[0][0];
    const charlas = screens.find((screen) => screen.kind === 'charlas')!;
    expect(charlas.groups[0].talks).toEqual([
      { title: 'Una charla', speakers: 'Juan Pérez, ana oradora' },
      { title: 'Otra charla', speakers: 'Juan Pérez' },
    ]);
    // The same person under two typed names is one speaker; the one without account keeps theirs.
    expect(charlas.stats[0]).toMatchObject({ value: 2 });
    expect(JSON.stringify(screens)).not.toContain('Juancito');
  });

  it('hands the frame only derived numbers and texts, never rows of the database', async () => {
    await renderPage();
    const { screens } = jest.mocked(WrappedStory).mock.calls[0][0];
    const payload = JSON.stringify(screens);
    for (const secret of [
      '+54 9 381 555 0000',
      'Puesto secreto',
      'Empresa secreta',
      'Carrera secreta',
      'Lugar secreto',
      'DESCUENTO-SECRETO',
      'Calle secreta 123',
      'speakerPhone',
      'discountCode',
    ]) {
      expect(payload).not.toContain(secret);
    }
    expect(payload).toContain('Ana Oradora');
  });

  it('draws the fortunes from the visible consejos and the counts from all of them', async () => {
    await renderPage();
    const all = jest
      .mocked(WrappedStory)
      .mock.calls[0][0].screens.find((screen) => screen.kind === 'consejos');
    jest.mocked(WrappedStory).mockClear();

    jest.mocked(visibleExtractedConsejos).mockResolvedValue([]);
    await renderPage();
    const hidden = jest
      .mocked(WrappedStory)
      .mock.calls[0][0].screens.find((screen) => screen.kind === 'consejos');

    if (all?.kind !== 'consejos' || hidden?.kind !== 'consejos') throw new Error('no consejos');
    expect(all.fortunes.length).toBeGreaterThan(0);
    expect(hidden.fortunes).toEqual([]);
    expect(hidden.hero).toEqual(all.hero);
    expect(hidden.stats).toEqual(all.stats);
  });

  it('has no way to download images for whoever is not an admin', async () => {
    await renderPage();
    expect(jest.mocked(WrappedStory).mock.calls[0][0].exportYear).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Descargar imagen' })).not.toBeInTheDocument();
  });

  it('lets an admin download the screens of that year as images', async () => {
    jest.mocked(getAdminUser).mockResolvedValue({ id: 'admin', role: 'ADMIN' } as never);
    await renderPage();
    expect(jest.mocked(WrappedStory).mock.calls[0][0].exportYear).toBe(2026);
    expect(screen.getByRole('button', { name: 'Descargar imagen' })).toBeInTheDocument();
  });

  it('only reads: it counts no visit and writes nothing', async () => {
    await renderPage();
    expect(trackPageVisit).not.toHaveBeenCalled();
  });

  it('waits for the request before reading anything', async () => {
    await renderPage();
    const connectionOrder = jest.mocked(connection).mock.invocationCallOrder[0];
    for (const read of [fetchEvents, fetchPublicTalks, getCommunityStats, listAdvice]) {
      expect(jest.mocked(read).mock.invocationCallOrder[0]).toBeGreaterThan(connectionOrder);
    }
  });

  it.each(['2025', '2027', '2099', 'abc', '2026.5', '02026'])(
    'is not found for %s',
    async (year) => {
      expect(await thrownBy(() => WrappedPage(params(year)))).toBe('NEXT_NOT_FOUND');
      expect(fetchEvents).not.toHaveBeenCalled();
    },
  );

  it('reads the current year on every request', async () => {
    jest.setSystemTime(new Date('2027-03-10T15:00:00Z'));
    expect(await thrownBy(() => WrappedPage(params('2028')))).toBe('NEXT_NOT_FOUND');
    await renderPage('2027');
    expect(screen.getByText('El 2027 de la comunidad')).toBeInTheDocument();
  });
});

describe('/wrapped/[year] metadata', () => {
  it('names the tab like a command and carries the share titles', async () => {
    const metadata = await generateMetadata(params('2026'));
    expect(metadata.title).toBe('tree ~/wrapped/2026');
    const description =
      'El resumen del año de programaConNosotros: eventos, charlas, conversaciones, consejos y el repo.';
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({
      title: 'Wrapped 2026 | programaConNosotros',
      description,
      url: expect.stringMatching(/\/wrapped\/2026$/),
      type: 'website',
      siteName: 'programaConNosotros',
    });
    expect(metadata.twitter).toMatchObject({
      card: 'summary_large_image',
      title: 'Wrapped 2026 | programaConNosotros',
      description,
    });
  });

  it('is not found for a year that does not exist', async () => {
    expect(await thrownBy(() => generateMetadata(params('2099')))).toBe('NEXT_NOT_FOUND');
    expect(connection).toHaveBeenCalled();
  });
});
