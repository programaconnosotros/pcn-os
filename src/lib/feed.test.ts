import { prismaMock } from '@/test/prisma';
import { conversationHref } from '@/components/conversations/conversation-utils';
import type { Conversation } from '@/data/whatsapp-conversations';
import type { ChangelogEntry } from '@/data/changelog';
import { getEventNames } from '@/lib/event-index';
import { fetchFeed, listHiddenFeedItems, toFeedDay } from './feed';

const mockConversations: Conversation[] = [];
const mockChangelog: ChangelogEntry[] = [];

jest.mock('@/data/whatsapp-conversations', () => ({
  get conversations() {
    return mockConversations;
  },
}));
jest.mock('@/data/changelog', () => ({
  get changelog() {
    return mockChangelog;
  },
}));
const mockPlatforms: unknown[] = [];
jest.mock('@/data/recommended-courses', () => ({
  get learningPlatforms() {
    return mockPlatforms;
  },
}));
const mockConsejos: unknown[] = [];
const mockTestimonials: unknown[] = [];
const mockTimelines: unknown[] = [];
jest.mock('@/lib/hidden-consejos', () => ({
  visibleExtractedConsejos: async () => mockConsejos,
}));
jest.mock('@/data/testimonios-extraidos', () => ({
  get extractedTestimonials() {
    return mockTestimonials;
  },
}));
jest.mock('@/data/opiniones-tecnologia', () => ({
  get technologyTimelines() {
    return mockTimelines;
  },
}));
jest.mock('@/lib/event-index', () => ({ getEventNames: jest.fn() }));
jest.mock('@/lib/identity-links', () => ({ getIdentityMap: jest.fn(async () => ({})) }));
const mockContributors: unknown[] = [];
jest.mock('@/lib/github-stats', () => ({
  getCollaborationStats: async () => ({ topContributors: mockContributors }),
}));
jest.mock('@/lib/gallery-signing', () => ({
  signGallerySrc: (src: string) => ({ url: `signed:${src}` }),
}));

const at = (iso: string) => new Date(iso);

const emptySources = () => {
  prismaMock.event.findMany.mockResolvedValue([]);
  prismaMock.talk.findMany.mockResolvedValue([]);
  prismaMock.galleryItem.findMany.mockResolvedValue([]);
  prismaMock.setup.findMany.mockResolvedValue([]);
  prismaMock.project.findMany.mockResolvedValue([]);
  prismaMock.forumPost.findMany.mockResolvedValue([]);
  prismaMock.advice.findMany.mockResolvedValue([]);
  prismaMock.announcement.findMany.mockResolvedValue([]);
  prismaMock.news.findMany.mockResolvedValue([]);
  prismaMock.testimonial.findMany.mockResolvedValue([]);
  prismaMock.workPlace.findMany.mockResolvedValue([]);
  prismaMock.jobOffers.findMany.mockResolvedValue([]);
  prismaMock.user.findMany.mockResolvedValue([]);
  prismaMock.recommendation.findMany.mockResolvedValue([]);
  prismaMock.userBadge.findMany.mockResolvedValue([]);
  prismaMock.blogPost.findMany.mockResolvedValue([]);
  prismaMock.hiddenFeedItem.findMany.mockResolvedValue([]);
};

const recommendation = (fields: Record<string, unknown>) => ({
  id: 'r1',
  kind: 'VIDEO',
  slug: 'abcdefghijk',
  title: 'Recomendado',
  description: '',
  url: null,
  author: null,
  source: null,
  imageUrl: null,
  durationSeconds: null,
  isTalk: false,
  reviewedAt: at('2026-06-01T15:00:00Z'),
  ...fields,
});

beforeEach(() => {
  mockPlatforms.length = 0;
  mockConsejos.length = 0;
  mockTestimonials.length = 0;
  mockTimelines.length = 0;
  mockContributors.length = 0;
  mockConversations.length = 0;
  mockChangelog.length = 0;
  jest.mocked(getEventNames).mockResolvedValue({});
  emptySources();
});

describe('toFeedDay', () => {
  it("counts days in Argentina's time zone", () => {
    // 01:00 UTC is still the previous evening in Buenos Aires.
    expect(toFeedDay(at('2026-05-02T01:00:00Z'))).toBe('2026-05-01');
    expect(toFeedDay(at('2026-05-02T04:00:00Z'))).toBe('2026-05-02');
  });
});

describe('fetchFeed', () => {
  it("announces each developer's first merged PR, linked to their profile when linked", async () => {
    const { getIdentityMap } = jest.requireMock('@/lib/identity-links');
    getIdentityMap.mockResolvedValueOnce({ ada: { id: 'u1', name: 'Ada Lovelace', image: null } });
    mockContributors.push(
      {
        login: 'ada',
        commits: 9,
        mergedPrs: 2,
        firstContributionWeek: '2025-01-05T00:00:00Z',
        pulls: [
          { number: 9, title: 'feat: b', mergedAt: '2025-03-01T15:00:00Z' },
          { number: 3, title: 'fix(ui): botón roto', mergedAt: '2025-02-01T15:00:00Z' },
        ],
      },
      { login: 'old', commits: 4, mergedPrs: 0, firstContributionWeek: '2024-06-16T00:00:00Z' },
    );

    const items = await fetchFeed();
    expect(items).toEqual([
      expect.objectContaining({
        id: 'desarrollo-ada',
        kind: 'desarrollo',
        day: '2025-02-01',
        title: 'Ada Lovelace hizo su primera contribución al sitio',
        description: 'Su primera PR: “Botón roto”. Ya suma 2 PRs mergeadas.',
        href: '/perfil/u1?tab=contribuciones',
      }),
      expect.objectContaining({
        id: 'desarrollo-old',
        title: 'old hizo su primera contribución al sitio',
        href: '/desarrollo#team',
      }),
    ]);
  });

  it('is empty when nothing happened', async () => {
    expect(await fetchFeed()).toEqual([]);
  });

  it('leaves out the items an admin hid', async () => {
    prismaMock.event.findMany.mockResolvedValue([
      {
        id: 'e1',
        name: 'Visible',
        date: at('2026-06-10T22:00:00Z'),
        isOnline: false,
        publishedAt: at('2026-06-01T15:00:00Z'),
      },
      {
        id: 'e2',
        name: 'Oculto',
        date: at('2026-06-20T22:00:00Z'),
        isOnline: false,
        publishedAt: at('2026-06-02T15:00:00Z'),
      },
    ] as never);
    prismaMock.hiddenFeedItem.findMany.mockResolvedValue([{ itemId: 'evento-e2' }] as never);

    expect((await fetchFeed()).map((item) => item.id)).toEqual(['evento-e1']);
  });

  it('shows events published on or before their date, skipping backfilled ones', async () => {
    prismaMock.event.findMany.mockResolvedValue([
      {
        id: 'e1',
        name: 'Meetup',
        date: at('2026-06-10T22:00:00Z'),
        isOnline: false,
        publishedAt: at('2026-06-01T15:00:00Z'),
      },
      {
        id: 'e2',
        name: 'Online talk',
        date: at('2026-06-20T22:00:00Z'),
        isOnline: true,
        publishedAt: at('2026-06-20T12:00:00Z'),
      },
      {
        id: 'old',
        name: 'Backfilled',
        date: at('2024-01-01T22:00:00Z'),
        isOnline: false,
        publishedAt: at('2026-06-05T12:00:00Z'),
      },
    ] as never);
    const feed = await fetchFeed();
    expect(feed.map((item) => item.id)).toEqual(['evento-e2', 'evento-e1']);
    expect(feed[0]).toMatchObject({
      kind: 'evento',
      day: '2026-06-20',
      href: '/eventos/e2',
      description: 'Nuevo evento online para el 2026-06-20. Sumate.',
    });
    expect(feed[1].description).toBe('Nuevo evento para el 2026-06-10. Sumate.');
  });

  it('tells online talks, which get recorded, from in-person ones, which do not', async () => {
    const talk = (fields: Record<string, unknown>) => ({
      title: 'Charla',
      videoUrl: null,
      manualEventDate: null,
      manualEventLocation: null,
      event: null,
      speakers: [],
      ...fields,
    });
    const event = (fields: Record<string, unknown>) => ({
      id: 'e1',
      date: at('2026-06-20T22:00:00Z'),
      isOnline: false,
      placeName: 'Once57',
      city: 'Montevideo',
      ...fields,
    });
    prismaMock.talk.findMany.mockResolvedValue([
      talk({
        id: 'recorded',
        title: 'Testing',
        createdAt: at('2026-06-06T15:00:00Z'),
        videoUrl: 'https://youtu.be/SlGRN8jh2RI',
        event: event({ isOnline: true, date: at('2026-06-01T22:00:00Z') }),
        speakers: [{ speakerName: 'Ana' }, { speakerName: 'Beto' }],
      }),
      talk({
        id: 'vimeo',
        createdAt: at('2026-06-05T15:00:00Z'),
        videoUrl: 'https://vimeo.com/1',
      }),
      talk({ id: 'live', createdAt: at('2026-06-04T15:00:00Z'), event: event({}) }),
      talk({
        id: 'past',
        createdAt: at('2026-06-03T15:00:00Z'),
        manualEventDate: at('2025-04-01T22:00:00Z'),
        manualEventLocation: 'Sinergia',
      }),
      talk({
        id: 'online',
        createdAt: at('2026-06-02T15:00:00Z'),
        event: event({ isOnline: true }),
      }),
      talk({ id: 'unknown', createdAt: at('2026-06-01T15:00:00Z') }),
    ] as never);
    const [recorded, vimeo, live, past, online, unknown] = await fetchFeed();

    expect(recorded).toMatchObject({
      id: 'charla-recorded',
      kind: 'charla',
      tag: 'charla online',
      meta: 'Ana, Beto',
      description: 'Ya está la grabación disponible.',
      href: '/charlas?item=recorded',
      media: { type: 'youtube', videoId: 'SlGRN8jh2RI' },
      mark: { contentType: 'video', contentId: 'SlGRN8jh2RI' },
    });
    expect(vimeo).toMatchObject({ url: 'https://vimeo.com/1', href: '/charlas?item=vimeo' });
    expect(vimeo.media).toBeUndefined();

    // In-person talks never get a player or watch marks.
    expect(live).toMatchObject({
      tag: 'charla presencial',
      description: 'Presencial en Once57, Montevideo, el 2026-06-20. No se graba: se ve en vivo.',
      href: '/eventos/e1',
    });
    expect(live.media).toBeUndefined();
    expect(live.mark).toBeUndefined();
    expect(past).toMatchObject({
      tag: 'charla presencial',
      description: 'Se dio presencial en Sinergia.',
      href: '/charlas?item=past',
    });

    expect(online).toMatchObject({
      tag: 'charla online',
      description: 'Online, el 2026-06-20. Después queda la grabación.',
      href: '/eventos/e1',
    });
    expect(online.mark).toBeUndefined();

    expect(unknown.tag).toBeUndefined();
    expect(unknown.meta).toBeUndefined();
    expect(unknown.description).toBeUndefined();
  });

  it('groups gallery uploads by day and event and signs their thumbnails', async () => {
    const photo = (id: string, createdAt: string, event?: { id: string; name: string }) => ({
      id,
      kind: 'PHOTO',
      src: `full/${id}`,
      thumbSrc: `thumb/${id}`,
      createdAt: at(createdAt),
      event: event ?? null,
    });
    const meetup = { id: 'e1', name: 'Meetup' };
    prismaMock.galleryItem.findMany.mockResolvedValue([
      photo('p1', '2026-06-03T20:00:00Z', meetup),
      photo('p2', '2026-06-03T19:00:00Z', meetup),
      { ...photo('v1', '2026-06-03T18:00:00Z', meetup), kind: 'VIDEO' },
      photo('p3', '2026-06-03T17:00:00Z', meetup),
      photo('p4', '2026-06-03T16:00:00Z', meetup),
      photo('solo', '2026-06-02T16:00:00Z'),
      { ...photo('v2', '2026-06-01T16:00:00Z'), kind: 'VIDEO' },
      { ...photo('v3', '2026-06-01T15:00:00Z'), kind: 'VIDEO' },
    ] as never);
    const feed = await fetchFeed();
    expect(prismaMock.galleryItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { legacyId: null, status: 'APPROVED' }, take: 120 }),
    );
    expect(feed).toHaveLength(3);
    expect(feed[0]).toMatchObject({
      id: 'fotos-p1',
      kind: 'fotos',
      title: 'Meetup',
      meta: '4 fotos y 1 video',
      href: '/galeria?evento=e1',
    });
    expect(feed[0].thumbs).toEqual([
      { id: 'p1', src: 'signed:thumb/p1' },
      { id: 'p2', src: 'signed:thumb/p2' },
      { id: 'v1', src: 'signed:thumb/v1' },
      { id: 'p3', src: 'signed:thumb/p3' },
    ]);
    expect(feed[1]).toMatchObject({
      title: 'Nuevos recuerdos en la galería',
      meta: '1 foto',
      href: '/galeria/solo',
    });
    expect(feed[2]).toMatchObject({ meta: '2 videos', href: '/galeria' });
  });

  it('keeps at most six photo batches', async () => {
    prismaMock.galleryItem.findMany.mockResolvedValue(
      Array.from({ length: 8 }, (_, day) => ({
        id: `p${day}`,
        kind: 'PHOTO',
        src: 's',
        thumbSrc: 't',
        createdAt: at(`2026-06-1${day}T15:00:00Z`),
        event: null,
      })) as never,
    );
    expect(await fetchFeed()).toHaveLength(6);
  });

  it('lists setups with their thumbnail and projects with their author', async () => {
    prismaMock.setup.findMany.mockResolvedValue([
      {
        id: 's1',
        title: 'My desk',
        description: 'Two monitors',
        thumbUrl: 'thumb/s1',
        createdAt: at('2026-06-05T15:00:00Z'),
        author: { name: 'Ana' },
      },
    ] as never);
    prismaMock.project.findMany.mockResolvedValue([
      {
        id: 'pr1',
        title: 'CLI',
        description: 'A tool',
        createdAt: at('2026-06-04T15:00:00Z'),
        author: { name: 'Beto' },
      },
      {
        id: 'pr2',
        title: 'Orphan',
        description: 'No author',
        createdAt: at('2026-06-03T15:00:00Z'),
        author: null,
      },
    ] as never);
    const [setup, project, orphan] = await fetchFeed();
    expect(setup).toMatchObject({
      id: 'setup-s1',
      kind: 'setup',
      meta: 'Ana',
      href: '/setups/s1',
      thumbs: [{ id: 's1', src: 'signed:thumb/s1' }],
    });
    expect(project).toMatchObject({ id: 'proyecto-pr1', meta: 'Beto', href: '/proyectos/pr1' });
    expect(project.thumbs).toBeUndefined();
    expect(orphan.meta).toBeUndefined();
  });

  it('lists the latest conversations, tagging the ones summarized from an event', async () => {
    mockConversations.push(
      { title: 'Chat', date: '2026-06-01', summary: 'Hablamos.', participants: [] },
      {
        title: 'Meetup chat',
        date: '2026-06-02',
        summary: 'En el meetup.',
        eventId: 'e1',
        participants: [],
      },
    );
    jest.mocked(getEventNames).mockResolvedValue({ e1: 'Meetup' });
    const [fromEvent, fromChat] = await fetchFeed();
    expect(getEventNames).toHaveBeenCalledWith(['e1']);
    expect(fromEvent).toMatchObject({
      kind: 'conversacion',
      day: '2026-06-02',
      tag: 'evento',
      meta: 'Meetup',
      href: conversationHref(mockConversations[1]),
    });
    expect(fromChat.tag).toBeUndefined();
    expect(fromChat.id).toBe(`conversacion-${conversationHref(mockConversations[0])}`);
  });

  it('includes changelog entries for everyone but not admin-only ones', async () => {
    mockChangelog.push(
      { date: '2026-06-01', area: 'ui', title: 'Public', description: 'd', authors: [] },
      {
        date: '2026-06-02',
        area: 'admin',
        title: 'Admins',
        description: 'd',
        authors: [],
        audience: 'admins',
      },
      {
        date: '2026-05-01',
        area: 'eventos',
        title: 'Linked',
        description: 'd',
        authors: [],
        href: '/eventos',
      },
    );
    const feed = await fetchFeed();
    expect(feed.map((item) => item.title)).toEqual(['Public', 'Linked']);
    expect(feed[0]).toMatchObject({ kind: 'changelog', meta: 'ui', href: '/changelog' });
    expect(feed[1].href).toBe('/eventos');
  });

  it('announces the learning platforms recommended on /cursos from the day they were listed', async () => {
    mockPlatforms.push({
      name: 'Platzi',
      logo: '/learning-platform-logos/platzi.svg',
      description: 'Cursos en español.',
      highlights: [],
      url: 'https://platzi.com/',
      pricing: 'suscripción',
      addedOn: '2026-12-10',
    });
    expect(await fetchFeed()).toEqual([
      {
        id: 'plataforma-Platzi',
        kind: 'curso',
        tag: 'plataforma',
        day: '2026-12-10',
        sortKey: '2026-12-10',
        title: 'Platzi',
        meta: 'suscripción',
        description: 'Cursos en español.',
        href: '/cursos#plataformas',
        url: 'https://platzi.com/',
        media: { type: 'image', src: '/learning-platform-logos/platzi.svg', shape: 'logo' },
      },
    ]);
  });

  it('lists published news with its markdown body and its source', async () => {
    prismaMock.news.findMany.mockResolvedValue([
      {
        id: 'n1',
        title: 'Salió Node 26',
        body: '- **una**\n- otra',
        sourceUrl: 'https://nodejs.org/en/blog',
        sourceName: 'Blog de Node.js',
        createdAt: at('2026-12-10T15:00:00Z'),
      },
      {
        id: 'n2',
        title: 'Sin fuente',
        body: 'Texto',
        sourceUrl: null,
        sourceName: null,
        createdAt: at('2026-12-09T15:00:00Z'),
      },
    ] as any);
    const feed = await fetchFeed();
    expect(prismaMock.news.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { published: true } }),
    );
    expect(feed).toEqual([
      {
        id: 'noticia-n1',
        kind: 'noticia',
        day: '2026-12-10',
        sortKey: '2026-12-10T15:00:00.000Z',
        title: 'Salió Node 26',
        markdown: '- **una**\n- otra',
        href: '/feed#noticia-n1',
        meta: 'Blog de Node.js',
        url: 'https://nodejs.org/en/blog',
      },
      {
        id: 'noticia-n2',
        kind: 'noticia',
        day: '2026-12-09',
        sortKey: '2026-12-09T15:00:00.000Z',
        title: 'Sin fuente',
        markdown: 'Texto',
        href: '/feed#noticia-n2',
      },
    ]);
  });

  it('announces approved recommendations from the day they were approved', async () => {
    prismaMock.recommendation.findMany.mockResolvedValue([
      recommendation({
        id: 'talk',
        slug: 'SlGRN8jh2RI',
        title: 'Charla de JSConf',
        author: 'Ana',
        source: 'JSConf',
        durationSeconds: 1800,
        isTalk: true,
        reviewedAt: at('2026-06-03T15:00:00Z'),
      }),
      recommendation({
        id: 'art',
        kind: 'ARTICLE',
        slug: '42',
        title: 'Un artículo',
        description: 'De qué se trata',
        url: 'https://example.com/a',
        author: 'Beto',
        imageUrl: 'https://example.com/avatar.png',
        reviewedAt: at('2026-06-02T15:00:00Z'),
      }),
      recommendation({
        id: 'course',
        kind: 'COURSE',
        slug: 'rust-101',
        title: 'Rust',
        url: 'https://example.com/rust',
      }),
    ] as never);

    const [talk, article, course] = await fetchFeed();

    expect(prismaMock.recommendation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'APPROVED', reviewedAt: { not: null } } }),
    );
    expect(talk).toEqual({
      id: 'recomendacion-talk',
      kind: 'charla',
      tag: 'charla recomendada',
      day: '2026-06-03',
      sortKey: '2026-06-03T15:00:00.000Z',
      title: 'Charla de JSConf',
      meta: 'Ana · JSConf',
      href: '/charlas?tab=externas&item=SlGRN8jh2RI',
      media: { type: 'youtube', videoId: 'SlGRN8jh2RI', durationSeconds: 1800 },
      mark: { contentType: 'video', contentId: 'SlGRN8jh2RI' },
    });
    expect(article).toMatchObject({
      kind: 'lectura',
      tag: 'artículo',
      description: 'De qué se trata',
      href: '/lectura?item=42',
      url: 'https://example.com/a',
      media: { type: 'image', src: 'https://example.com/avatar.png', shape: 'avatar' },
      mark: { contentType: 'article', contentId: '42' },
    });
    expect(course).toMatchObject({
      kind: 'curso',
      href: '/cursos/rust-101',
      url: 'https://example.com/rust',
      description: 'Curso recomendado',
    });
    expect(course.media).toBeUndefined();
    expect(course.mark).toBeUndefined();
  });

  it('links each recommendation to its own item on the page that lists it', async () => {
    prismaMock.recommendation.findMany.mockResolvedValue([
      recommendation({ id: 'v', kind: 'VIDEO', slug: 'abcdefghijk' }),
      recommendation({ id: 'b', kind: 'BOOK', slug: 'clean-code' }),
      recommendation({ id: 's', kind: 'SERIES', slug: 'mr-robot' }),
      recommendation({ id: 'i', kind: 'INFLUENCER', slug: 'midudev' }),
    ] as never);

    expect((await fetchFeed()).map((item) => item.href)).toEqual([
      '/videos?item=abcdefghijk',
      '/lectura?tab=libros&item=clean-code',
      '/series-y-peliculas?item=rec-s',
      '/influencers?item=rec-i',
    ]);
  });

  it('keeps the whole summary of a recommended talk, for the row to fold', async () => {
    const summary = 'Una charla larga. '.repeat(20).trim();
    prismaMock.recommendation.findMany.mockResolvedValue([
      recommendation({
        id: 'talk',
        description: summary,
        isTalk: true,
        reviewedAt: at('2026-06-03T15:00:00Z'),
      }),
    ] as never);

    const [talk] = await fetchFeed();
    expect(talk.description).toBe(summary);
  });

  it('groups the consejos taken from each conversation, crediting linked profiles', async () => {
    const { getIdentityMap } = jest.requireMock('@/lib/identity-links');
    getIdentityMap.mockImplementation(async (kind: string) =>
      kind === 'whatsapp' ? { ana: { id: 'u1', name: 'Ana López', image: null } } : {},
    );
    const conversation = (hash: string, date: string) => ({
      hash,
      date,
      title: `Charla ${hash}`,
      href: `/conversaciones?c=${hash}`,
    });
    mockConsejos.push(
      {
        id: 'auto-a-ana',
        member: 'ana',
        content: 'Testeá todo',
        conversation: conversation('a', '2026-06-01'),
      },
      {
        id: 'auto-a-beto',
        member: 'beto',
        content: 'Y documentá',
        conversation: conversation('a', '2026-06-01'),
      },
      {
        id: 'auto-b-ana',
        member: 'ana',
        content: 'Dormí bien',
        conversation: conversation('b', '2026-06-05'),
      },
    );

    const [single, group] = await fetchFeed();

    expect(single).toMatchObject({
      id: 'consejos-b',
      kind: 'consejo',
      day: '2026-06-05',
      title: 'Dormí bien',
      meta: 'Ana López',
      href: '/consejos/auto-b-ana',
    });
    expect(group).toMatchObject({
      id: 'consejos-a',
      title: '2 consejos de "Charla a"',
      meta: 'Ana López, beto',
      description: 'Testeá todo',
      href: '/consejos',
    });
    getIdentityMap.mockImplementation(async () => ({}));
  });

  it("announces the group's technology opinions, one entry per conversation", async () => {
    const opinion = (hash: string, date: string, text: string) => ({
      date,
      stance: 'positiva',
      text,
      conversation: { title: `Charla ${hash}`, hash, href: `/conversaciones?c=${hash}` },
    });
    mockTimelines.push(
      {
        slug: 'react',
        name: 'React',
        summary: '',
        opinions: [opinion('a', '2026-06-01', 'Le gusta')],
      },
      { slug: 'bun', name: 'Bun', summary: '', opinions: [opinion('a', '2026-06-01', 'Rápido')] },
    );

    expect(await fetchFeed()).toEqual([
      {
        id: 'opinion-a',
        kind: 'opinion',
        day: '2026-06-01',
        sortKey: '2026-06-01',
        title: 'Qué opina el grupo de React, Bun',
        meta: 'Charla a',
        description: 'Le gusta',
        href: '/conversaciones/opiniones#react',
      },
    ]);
  });

  it('lists extracted testimonials and the badges members won', async () => {
    mockTestimonials.push({
      id: 'auto-a-ana',
      member: 'Ana',
      content: 'Conseguí laburo gracias al grupo',
      conversation: { date: '2026-06-01', title: 't', hash: 'a', href: '/c' },
    });
    prismaMock.userBadge.findMany.mockResolvedValue([
      {
        id: 'ub1',
        awardedAt: at('2026-06-02T15:00:00Z'),
        user: { id: 'u1', name: 'Beto' },
        badge: { name: 'Mentor', description: 'Ayudó a muchos' },
      },
    ] as never);

    const [badge, testimonial] = await fetchFeed();

    expect(badge).toMatchObject({
      id: 'insignia-ub1',
      kind: 'insignia',
      day: '2026-06-02',
      title: 'Beto ganó la insignia "Mentor"',
      description: 'Ayudó a muchos',
      href: '/perfil/u1',
    });
    expect(testimonial).toMatchObject({
      id: 'testimonio-auto-a-ana',
      kind: 'testimonio',
      title: 'Ana contó qué le dejó la comunidad',
      href: '/testimonios',
    });
  });

  it('orders by day, then by time within the day, and caps the feed at 80 items', async () => {
    prismaMock.talk.findMany.mockResolvedValue([
      {
        id: 'late',
        title: 'Late',
        createdAt: at('2026-06-01T22:00:00Z'),
        videoUrl: null,
        speakers: [],
      },
      {
        id: 'early',
        title: 'Early',
        createdAt: at('2026-06-01T12:00:00Z'),
        videoUrl: null,
        speakers: [],
      },
    ] as never);
    mockChangelog.push({
      date: '2026-06-01',
      area: 'ui',
      title: 'Same day',
      description: 'd',
      authors: [],
    });
    const feed = await fetchFeed();
    expect(feed.map((item) => item.title)).toEqual(['Late', 'Early', 'Same day']);

    for (let i = 0; i < 40; i++)
      mockConversations.push({
        title: `c${i}`,
        date: `2026-0${(i % 9) + 1}-10`,
        summary: '',
        participants: [],
      });
    for (let i = 0; i < 40; i++)
      mockChangelog.push({
        date: '2025-01-01',
        area: 'ui',
        title: `l${i}`,
        description: '',
        authors: [],
      });
    prismaMock.project.findMany.mockResolvedValue(
      Array.from({ length: 15 }, (_, i) => ({
        id: `p${i}`,
        title: `p${i}`,
        description: '',
        createdAt: at('2026-01-01T15:00:00Z'),
        author: null,
      })) as never,
    );
    prismaMock.setup.findMany.mockResolvedValue(
      Array.from({ length: 15 }, (_, i) => ({
        id: `s${i}`,
        title: `s${i}`,
        description: '',
        thumbUrl: 't',
        createdAt: at('2026-01-02T15:00:00Z'),
        author: { name: 'Ana' },
      })) as never,
    );
    prismaMock.recommendation.findMany.mockResolvedValue(
      Array.from({ length: 30 }, (_, i) => recommendation({ id: `r${i}`, slug: `r${i}` })) as never,
    );
    // 15 conversations + 15 changelog entries + 15 projects + 15 setups + 2 talks + 30 recommendations.
    expect(await fetchFeed()).toHaveLength(80);
  });

  it('credits a forum thread with no author to a community member', async () => {
    prismaMock.forumPost.findMany.mockResolvedValue([
      {
        id: 'f2',
        title: 'Un tema extraído',
        createdAt: at('2026-05-10T15:00:00Z'),
        author: null,
        category: { name: 'General' },
        _count: { comments: 0 },
      },
    ] as never);

    const feed = await fetchFeed();
    expect(feed.find((item) => item.kind === 'foro')).toMatchObject({
      title: 'Un tema extraído',
      meta: 'Miembro de la comunidad',
      href: '/foro/tema/f2',
    });
  });

  it('lists forum threads, consejos, announcements, testimonials and places', async () => {
    const day = at('2026-05-10T15:00:00Z');
    prismaMock.forumPost.findMany.mockResolvedValue([
      {
        id: 'f1',
        title: 'Monorepos',
        createdAt: day,
        author: { name: 'Ana' },
        category: { name: 'Ayuda' },
        _count: { comments: 2 },
      },
    ] as never);
    prismaMock.advice.findMany.mockResolvedValue([
      { id: 'a1', content: 'Leé el código de otros', createdAt: day, author: { name: 'Bruno' } },
    ] as never);
    prismaMock.announcement.findMany.mockResolvedValue([
      { id: 'n1', title: 'Nuevo sponsor', content: 'Llegó', createdAt: day },
    ] as never);
    prismaMock.testimonial.findMany.mockResolvedValue([
      { id: 't1', body: 'Conseguí trabajo', createdAt: day, user: { name: 'Caro' } },
    ] as never);
    prismaMock.workPlace.findMany.mockResolvedValue([
      {
        id: 'w1',
        name: 'Café Martínez',
        city: 'Córdoba',
        createdAt: day,
        author: { name: 'Dani' },
      },
    ] as never);

    prismaMock.jobOffers.findMany.mockResolvedValue([
      {
        id: 'j1',
        title: 'Frontend developer',
        company: 'Acme',
        location: 'Remoto',
        description: 'React y TypeScript',
        createdAt: day,
      },
    ] as never);

    const feed = await fetchFeed();
    const byKind = Object.fromEntries(feed.map((item) => [item.kind, item]));
    expect(byKind.empleo).toMatchObject({
      title: 'Frontend developer en Acme',
      meta: 'Remoto',
      href: '/empleos?q=Frontend%20developer',
    });
    expect(byKind.foro).toMatchObject({
      title: 'Monorepos',
      meta: 'Ana',
      description: 'Tema nuevo en Ayuda · 2 respuestas',
      href: '/foro/tema/f1',
    });
    expect(byKind.consejo).toMatchObject({ title: 'Leé el código de otros', href: '/consejos/a1' });
    expect(byKind.anuncio).toMatchObject({ title: 'Nuevo sponsor', href: '/anuncios?item=n1' });
    expect(byKind.testimonio).toMatchObject({
      title: 'Caro contó qué le dejó la comunidad',
      href: '/testimonios/t1',
    });
    expect(byKind.lugar).toMatchObject({
      title: 'Café Martínez, en Córdoba',
      href: '/lugares?item=w1',
    });
    expect(prismaMock.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { published: true } }),
    );
  });

  it('groups new members by day, naming a few, and links a lone newcomer to their profile', async () => {
    prismaMock.user.findMany.mockResolvedValue([
      { name: 'Ana Pérez', createdAt: at('2026-05-10T20:00:00Z') },
      { name: 'Bruno Díaz', createdAt: at('2026-05-10T18:00:00Z') },
      { name: 'Caro Gómez', createdAt: at('2026-05-10T17:00:00Z') },
      { name: 'Dani Ruiz', createdAt: at('2026-05-10T16:00:00Z') },
      { id: 'u-eva', name: 'Eva Sosa', createdAt: at('2026-05-08T16:00:00Z') },
    ] as never);

    const members = (await fetchFeed()).filter((item) => item.kind === 'miembros');
    expect(
      members.map(({ day, title, description, href }) => ({ day, title, description, href })),
    ).toEqual([
      {
        day: '2026-05-10',
        title: '4 personas se sumaron a la comunidad',
        description: 'Ana, Bruno, Caro y 1 más. ¡Denles la bienvenida!',
        href: '/miembros',
      },
      {
        day: '2026-05-08',
        title: 'Eva se sumó a la comunidad',
        description: '¡Dale la bienvenida!',
        href: '/perfil/u-eva',
      },
    ]);
  });
});

describe('listHiddenFeedItems', () => {
  it('lists the hidden items newest first, with who hid them', async () => {
    prismaMock.hiddenFeedItem.findMany.mockResolvedValue([{ itemId: 'evento-e1' }] as never);
    expect(await listHiddenFeedItems()).toEqual([{ itemId: 'evento-e1' }]);
    expect(prismaMock.hiddenFeedItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
    );
  });
});
