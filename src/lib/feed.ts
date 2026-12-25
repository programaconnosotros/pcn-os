import { conversationHref } from '@/components/conversations/conversation-utils';
import { changelog } from '@/data/changelog';
import { learningPlatforms } from '@/data/recommended-courses';
import { conversations } from '@/data/whatsapp-conversations';
import { galleryQuery } from '@/lib/gallery-filters';
import { visibleGalleryItem } from '@/lib/gallery';
import { signGallerySrc } from '@/lib/gallery-signing';
import prisma from '@/lib/prisma';
import { authorName } from '@/lib/forum-utils';
import { cached } from '@/lib/cache';
import { FEED_MODELS } from '@/lib/feed-models';
import { getEventNames } from '@/lib/event-index';
import { getCollaborationStats } from '@/lib/github-stats';
import { getIdentityMap } from '@/lib/identity-links';
import { pullSummary } from '@/lib/pull-kinds';
import { ACTIVE_USER } from '@/lib/active-user';
import { listOpenJobOffers } from '@/lib/job-offers';
import { excerpt } from '@/actions/notifications/excerpt';
import { youtubeId } from '@/lib/youtube';
import { visibleExtractedConsejos } from '@/lib/hidden-consejos';
import { extractedTestimonials } from '@/data/testimonios-extraidos';
import { technologyTimelines } from '@/data/opiniones-tecnologia';
import type { RecommendationKind } from '@/generated/prisma/client';
import { PUBLISHED_EVENT } from '@/lib/event-visibility';
import { itemHref } from '@/lib/item-link';

export type FeedKind =
  | 'evento'
  | 'charla'
  | 'fotos'
  | 'setup'
  | 'proyecto'
  | 'conversacion'
  | 'changelog'
  | 'desarrollo'
  | 'foro'
  | 'consejo'
  | 'anuncio'
  | 'noticia'
  | 'blog'
  | 'testimonio'
  | 'lugar'
  | 'empleo'
  | 'miembros'
  | 'video'
  | 'lectura'
  | 'curso'
  | 'serie'
  | 'influencer'
  | 'opinion'
  | 'insignia';

/** A picture or a player that makes a row stand out: a talk you can watch right in the feed. */
export type FeedMedia =
  | { type: 'youtube'; videoId: string; durationSeconds?: number }
  | { type: 'image'; src: string; shape: 'cover' | 'avatar' | 'logo' };

/** The personal marks a row offers (ver después, visto, para leer, leído), keyed like ContentMark. */
export interface FeedMark {
  contentType: 'video' | 'article';
  contentId: string;
}

export interface FeedItem {
  id: string;
  kind: FeedKind;
  /** YYYY-MM-DD, the community's day it happened on. */
  day: string;
  /** Full ISO timestamp (or the day itself) used to order items within a day. */
  sortKey: string;
  title: string;
  description?: string;
  href: string;
  /** Short extra detail shown next to the kind, e.g. who gave the talk. */
  meta?: string;
  /** Overrides the kind's tag, e.g. a conversation summarized from an event, not the chat. */
  tag?: string;
  thumbs?: { id: string; src: string }[];
  media?: FeedMedia;
  mark?: FeedMark;
  /** The thing itself outside the site (an article, a book's page), opened in a new tab. */
  url?: string;
  /** A body written in markdown (news), shown whole and rendered instead of `description`. */
  markdown?: string;
}

// Days are counted in the community's own time zone, so an evening upload doesn't land on tomorrow.
const TIME_ZONE = 'America/Argentina/Buenos_Aires';
const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

export const toFeedDay = (date: Date) => dayFormatter.format(date);

const PER_SOURCE = 15;
// Photo batches are eye-catching; fewer of them keep the rest of the feed visible.
const GALLERY_BATCHES = 6;
const GALLERY_SAMPLE = 120;
const MAX_ITEMS = 80;

const eventItems = async (): Promise<FeedItem[]> => {
  const events = await prisma.event.findMany({
    where: PUBLISHED_EVENT,
    orderBy: { publishedAt: 'desc' },
    // Extra rows make up for the past events filtered out below.
    take: PER_SOURCE * 2,
    select: { id: true, name: true, date: true, isOnline: true, publishedAt: true },
  });
  // An event published after it happened (e.g. backfilling history) isn't news on the day it was
  // published, so only events published on or before their own date show up. A draft enters the
  // feed the day it's published.
  const published = events.flatMap(({ publishedAt, ...event }) =>
    publishedAt && toFeedDay(event.date) >= toFeedDay(publishedAt)
      ? [{ ...event, publishedAt }]
      : [],
  );
  return published.slice(0, PER_SOURCE).map((event) => ({
    id: `evento-${event.id}`,
    kind: 'evento',
    day: toFeedDay(event.publishedAt),
    sortKey: event.publishedAt.toISOString(),
    title: event.name,
    description: `Nuevo evento${event.isOnline ? ' online' : ''} para el ${toFeedDay(event.date)}. Sumate.`,
    href: `/eventos/${event.id}`,
  }));
};

/**
 * Online talks are recorded and in-person ones aren't, so only a talk with a recording gets the
 * player and the watch marks; the rest say where to catch it live. A manual event (an old meetup
 * typed in by hand) counts as online only when its location says so.
 */
const talkModality = (talk: {
  event: { isOnline: boolean } | null;
  manualEventLocation: string | null;
}): 'online' | 'presencial' | null => {
  if (talk.event) return talk.event.isOnline ? 'online' : 'presencial';
  if (!talk.manualEventLocation) return null;
  return /online|virtual|remot/i.test(talk.manualEventLocation) ? 'online' : 'presencial';
};

const talkPlace = (talk: {
  event: { placeName: string | null; city: string | null } | null;
  manualEventLocation: string | null;
}) =>
  talk.event
    ? [talk.event.placeName, talk.event.city].filter(Boolean).join(', ')
    : (talk.manualEventLocation ?? '');

const talkItems = async (): Promise<FeedItem[]> => {
  const talks = await prisma.talk.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      title: true,
      createdAt: true,
      videoUrl: true,
      manualEventDate: true,
      manualEventLocation: true,
      event: {
        select: { id: true, date: true, isOnline: true, placeName: true, city: true },
      },
      speakers: { select: { speakerName: true }, orderBy: { order: 'asc' } },
    },
  });
  return talks.map((talk) => {
    const videoId = youtubeId(talk.videoUrl);
    const modality = talkModality(talk);
    const date = talk.event?.date ?? talk.manualEventDate;
    // Added before it happens: an announcement of what's coming, not of what was.
    const upcoming = !!date && toFeedDay(date) >= toFeedDay(talk.createdAt);
    const place = talkPlace(talk);
    const description = talk.videoUrl
      ? 'Ya está la grabación disponible.'
      : modality === 'presencial'
        ? upcoming
          ? `Presencial${place ? ` en ${place}` : ''}, el ${toFeedDay(date!)}. No se graba: se ve en vivo.`
          : `Se dio presencial${place ? ` en ${place}` : ''}.`
        : modality === 'online'
          ? upcoming
            ? `Online, el ${toFeedDay(date!)}. Después queda la grabación.`
            : 'Fue online: la grabación va a quedar en /charlas.'
          : undefined;
    return {
      id: `charla-${talk.id}`,
      kind: 'charla' as const,
      ...(modality && { tag: `charla ${modality}` }),
      day: toFeedDay(talk.createdAt),
      sortKey: talk.createdAt.toISOString(),
      title: talk.title,
      meta: talk.speakers.map((speaker) => speaker.speakerName).join(', ') || undefined,
      description,
      href:
        !talk.videoUrl && upcoming && talk.event
          ? `/eventos/${talk.event.id}`
          : itemHref('/charlas', talk.id),
      // The recording plays right on the feed; marks are keyed by its YouTube id, like every video.
      ...(videoId && {
        media: { type: 'youtube' as const, videoId },
        mark: { contentType: 'video' as const, contentId: videoId },
      }),
      // A recording that isn't on YouTube can't be embedded, so it opens where it lives.
      ...(talk.videoUrl && !videoId && { url: talk.videoUrl }),
    };
  });
};

/** Uploads are grouped by day and event, so one batch of 40 photos is a single entry. */
const galleryItems = async (): Promise<FeedItem[]> => {
  const items = await prisma.galleryItem.findMany({
    where: visibleGalleryItem,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: GALLERY_SAMPLE,
    select: {
      id: true,
      kind: true,
      src: true,
      thumbSrc: true,
      createdAt: true,
      event: { select: { id: true, name: true } },
    },
  });

  const batches = new Map<string, typeof items>();
  for (const item of items) {
    const key = `${toFeedDay(item.createdAt)}:${item.event?.id ?? ''}`;
    batches.set(key, [...(batches.get(key) ?? []), item]);
  }

  return [...batches.values()].slice(0, GALLERY_BATCHES).map((batch) => {
    const [first] = batch;
    const photos = batch.filter((item) => item.kind === 'PHOTO').length;
    const videos = batch.length - photos;
    const counts = [
      photos && `${photos} ${photos === 1 ? 'foto' : 'fotos'}`,
      videos && `${videos} ${videos === 1 ? 'video' : 'videos'}`,
    ].filter(Boolean);
    return {
      id: `fotos-${first.id}`,
      kind: 'fotos',
      day: toFeedDay(first.createdAt),
      sortKey: first.createdAt.toISOString(),
      title: first.event ? first.event.name : 'Nuevos recuerdos en la galería',
      meta: counts.join(' y '),
      href:
        batch.length === 1
          ? `/galeria/${first.id}`
          : `/galeria${galleryQuery({ eventId: first.event?.id })}`,
      // Signed in fetchFeed, after the cache.
      thumbs: batch.slice(0, 4).map((item) => ({ id: item.id, src: item.thumbSrc })),
    };
  });
};

const projectItems = async (): Promise<FeedItem[]> => {
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      title: true,
      description: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });
  return projects.map((project) => ({
    id: `proyecto-${project.id}`,
    kind: 'proyecto',
    day: toFeedDay(project.createdAt),
    sortKey: project.createdAt.toISOString(),
    title: project.title,
    meta: project.author?.name,
    description: project.description,
    href: `/proyectos/${project.id}`,
  }));
};

const setupItems = async (): Promise<FeedItem[]> => {
  const setups = await prisma.setup.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      title: true,
      description: true,
      thumbUrl: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });
  return setups.map((setup) => ({
    id: `setup-${setup.id}`,
    kind: 'setup',
    day: toFeedDay(setup.createdAt),
    sortKey: setup.createdAt.toISOString(),
    title: setup.title,
    meta: setup.author.name,
    description: setup.description,
    href: `/setups/${setup.id}`,
    thumbs: [{ id: setup.id, src: setup.thumbUrl }],
  }));
};

const conversationItems = async (): Promise<FeedItem[]> => {
  const latest = [...conversations]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PER_SOURCE);
  const eventIds = [...new Set(latest.flatMap((c) => (c.eventId ? [c.eventId] : [])))];
  const eventNames = new Map(Object.entries(await getEventNames(eventIds)));

  return latest.map((conversation) => ({
    id: `conversacion-${conversationHref(conversation)}`,
    kind: 'conversacion',
    day: conversation.date,
    sortKey: conversation.date,
    title: conversation.title,
    description: conversation.summary,
    href: conversationHref(conversation),
    // Summarized from an event (e.g. a virtual meetup), not from the WhatsApp group.
    ...(conversation.eventId && {
      tag: 'evento',
      meta: eventNames.get(conversation.eventId),
    }),
  }));
};

const changelogItems = (): FeedItem[] =>
  changelog
    .filter((entry) => entry.audience !== 'admins')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PER_SOURCE)
    .map((entry, index) => ({
      id: `changelog-${entry.date}-${index}`,
      kind: 'changelog',
      day: entry.date,
      sortKey: entry.date,
      title: entry.title,
      description: entry.description,
      meta: entry.area,
      href: entry.href ?? '/changelog',
    }));

/**
 * When each person joined the website's development: the day their first PR was merged (or, in
 * older snapshots without PRs, the week of their first commit), linked to their PCN profile when
 * their GitHub login is linked.
 */
const firstContributionItems = async (): Promise<FeedItem[]> => {
  const [stats, profiles] = await Promise.all([getCollaborationStats(), getIdentityMap('github')]);
  return stats.topContributors.flatMap((contributor) => {
    const first = [...(contributor.pulls ?? [])].sort((a, b) =>
      a.mergedAt.localeCompare(b.mergedAt),
    )[0];
    const when = first?.mergedAt ?? contributor.firstContributionWeek;
    if (!when) return [];
    const profile = profiles[contributor.login];
    const name = profile?.name ?? contributor.login;
    return [
      {
        id: `desarrollo-${contributor.login}`,
        kind: 'desarrollo' as const,
        day: toFeedDay(new Date(when)),
        sortKey: new Date(when).toISOString(),
        title: `${name} hizo su primera contribución al sitio`,
        description: first
          ? `Su primera PR: “${pullSummary(first.title)}”. Ya suma ${contributor.mergedPrs} ${contributor.mergedPrs === 1 ? 'PR mergeada' : 'PRs mergeadas'}.`
          : `Ya suma ${contributor.commits} commits en el repo.`,
        meta: `@${contributor.login}`,
        href: profile ? `/perfil/${profile.id}?tab=contribuciones` : '/desarrollo#team',
      },
    ];
  });
};

const forumItems = async (): Promise<FeedItem[]> => {
  const posts = await prisma.forumPost.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      title: true,
      createdAt: true,
      author: { select: { name: true } },
      category: { select: { name: true } },
      _count: { select: { comments: true } },
    },
  });
  return posts.map((post) => ({
    id: `foro-${post.id}`,
    kind: 'foro',
    day: toFeedDay(post.createdAt),
    sortKey: post.createdAt.toISOString(),
    title: post.title,
    meta: authorName(post.author),
    description: `Tema nuevo en ${post.category.name}${
      post._count.comments > 0
        ? ` · ${post._count.comments} ${post._count.comments === 1 ? 'respuesta' : 'respuestas'}`
        : '. Sumá tu respuesta.'
    }`,
    href: `/foro/tema/${post.id}`,
  }));
};

const adviceItems = async (): Promise<FeedItem[]> => {
  const advice = await prisma.advice.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: { id: true, content: true, createdAt: true, author: { select: { name: true } } },
  });
  return advice.map((item) => ({
    id: `consejo-${item.id}`,
    kind: 'consejo',
    day: toFeedDay(item.createdAt),
    sortKey: item.createdAt.toISOString(),
    title: excerpt(item.content, 90),
    meta: item.author.name,
    href: `/consejos/${item.id}`,
  }));
};

const announcementItems = async (): Promise<FeedItem[]> => {
  const announcements = await prisma.announcement.findMany({
    where: { published: true },
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: { id: true, title: true, content: true, createdAt: true },
  });
  return announcements.map((announcement) => ({
    id: `anuncio-${announcement.id}`,
    kind: 'anuncio',
    day: toFeedDay(announcement.createdAt),
    sortKey: announcement.createdAt.toISOString(),
    title: announcement.title,
    description: excerpt(announcement.content, 160),
    href: itemHref('/anuncios', announcement.id),
  }));
};

/** Interesting news the admins publish (through the MCP server), body in markdown. */
const newsItems = async (): Promise<FeedItem[]> => {
  const news = await prisma.news.findMany({
    where: { published: true },
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      title: true,
      body: true,
      sourceUrl: true,
      sourceName: true,
      createdAt: true,
    },
  });
  return news.map((item) => ({
    id: `noticia-${item.id}`,
    kind: 'noticia',
    day: toFeedDay(item.createdAt),
    sortKey: item.createdAt.toISOString(),
    title: item.title,
    markdown: item.body,
    href: `/feed#noticia-${item.id}`,
    ...(item.sourceName && { meta: item.sourceName }),
    ...(item.sourceUrl && { url: item.sourceUrl }),
  }));
};

const testimonialItems = async (): Promise<FeedItem[]> => {
  const testimonials = await prisma.testimonial.findMany({
    where: { user: ACTIVE_USER },
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: { id: true, body: true, createdAt: true, user: { select: { name: true } } },
  });
  return testimonials.map((testimonial) => ({
    id: `testimonio-${testimonial.id}`,
    kind: 'testimonio',
    day: toFeedDay(testimonial.createdAt),
    sortKey: testimonial.createdAt.toISOString(),
    title: `${testimonial.user.name} contó qué le dejó la comunidad`,
    description: excerpt(testimonial.body, 160),
    href: `/testimonios/${testimonial.id}`,
  }));
};

const workPlaceItems = async (): Promise<FeedItem[]> => {
  const places = await prisma.workPlace.findMany({
    orderBy: { createdAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      name: true,
      city: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });
  return places.map((place) => ({
    id: `lugar-${place.id}`,
    kind: 'lugar',
    day: toFeedDay(place.createdAt),
    sortKey: place.createdAt.toISOString(),
    title: `${place.name}, en ${place.city}`,
    meta: place.author.name,
    description: 'Un lugar nuevo para ir a laburar.',
    href: itemHref('/lugares', place.id),
  }));
};

const jobOfferItems = async (): Promise<FeedItem[]> => {
  const offers = await listOpenJobOffers();
  return offers.slice(0, PER_SOURCE).map((offer) => ({
    id: `empleo-${offer.id}`,
    kind: 'empleo',
    day: toFeedDay(offer.createdAt),
    sortKey: offer.createdAt.toISOString(),
    title: `${offer.title} en ${offer.company}`,
    meta: offer.location,
    description: excerpt(offer.description, 160),
    href: `/empleos?q=${encodeURIComponent(offer.title)}`,
  }));
};

/** New members, one entry per day: who joins is news, a row per person would flood the feed. */
const memberItems = async (): Promise<FeedItem[]> => {
  const users = await prisma.user.findMany({
    where: { ...ACTIVE_USER, emailVerified: true },
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: { id: true, name: true, createdAt: true },
  });
  const byDay = new Map<string, typeof users>();
  for (const user of users) {
    const day = toFeedDay(user.createdAt);
    byDay.set(day, [...(byDay.get(day) ?? []), user]);
  }
  return [...byDay.entries()].slice(0, PER_SOURCE).map(([day, joined]) => {
    const names = joined.map((user) => user.name.split(' ')[0]);
    const shown = names.slice(0, 3).join(', ');
    const rest = names.length - 3;
    return {
      id: `miembros-${day}`,
      kind: 'miembros' as const,
      day,
      sortKey: joined[0].createdAt.toISOString(),
      title:
        joined.length === 1
          ? `${names[0]} se sumó a la comunidad`
          : `${joined.length} personas se sumaron a la comunidad`,
      description:
        joined.length === 1
          ? '¡Dale la bienvenida!'
          : `${shown}${rest > 0 ? ` y ${rest} más` : ''}. ¡Denles la bienvenida!`,
      // One newcomer goes to their profile; several, to the members list.
      href: joined.length === 1 ? `/perfil/${joined[0].id}` : '/miembros',
    };
  });
};

const RECOMMENDATION_KINDS: Record<
  RecommendationKind,
  { kind: FeedKind; tag?: string; href: string; lead: string }
> = {
  VIDEO: { kind: 'video', href: '/videos', lead: '' },
  ARTICLE: { kind: 'lectura', tag: 'artículo', href: '/lectura', lead: 'Para leer' },
  BOOK: { kind: 'lectura', tag: 'libro', href: '/lectura', lead: 'Libro recomendado' },
  COURSE: {
    kind: 'curso',
    href: '/cursos',
    lead: 'Curso recomendado',
  },
  SERIES: { kind: 'serie', href: '/series-y-peliculas', lead: 'Para ver' },
  INFLUENCER: { kind: 'influencer', href: '/influencers', lead: 'Para seguir' },
};

const IMAGE_SHAPES: Partial<Record<RecommendationKind, 'cover' | 'avatar' | 'logo'>> = {
  ARTICLE: 'avatar',
  BOOK: 'cover',
  COURSE: 'logo',
  SERIES: 'cover',
  INFLUENCER: 'avatar',
};

/**
 * Recommendations from the day an admin approved them. The ones moved over from the old lists
 * in the repo were never reviewed (no `reviewedAt`), so they don't flood the feed as news.
 */
const recommendationItems = async (): Promise<FeedItem[]> => {
  const rows = await prisma.recommendation.findMany({
    where: { status: 'APPROVED', reviewedAt: { not: null } },
    orderBy: { reviewedAt: 'desc' },
    take: PER_SOURCE * 2,
    select: {
      id: true,
      kind: true,
      slug: true,
      title: true,
      description: true,
      url: true,
      author: true,
      source: true,
      imageUrl: true,
      durationSeconds: true,
      isTalk: true,
      reviewedAt: true,
    },
  });
  return rows.map((row) => {
    const config = RECOMMENDATION_KINDS[row.kind];
    const reviewedAt = row.reviewedAt!;
    const talk = row.kind === 'VIDEO' && row.isTalk;
    const shape = IMAGE_SHAPES[row.kind];
    const byline = [row.author, row.source].filter(Boolean).join(' · ');
    return {
      id: `recomendacion-${row.id}`,
      kind: talk ? 'charla' : config.kind,
      tag: talk ? 'charla recomendada' : config.tag,
      day: toFeedDay(reviewedAt),
      sortKey: reviewedAt.toISOString(),
      title: row.title,
      meta: byline || undefined,
      // Whole, since the row folds it to a few lines with "ver más". A video's thumbnail says
      // enough; the others get a short lead when they have no description.
      description: row.description || (row.kind === 'VIDEO' ? undefined : config.lead),
      // Straight to the item on its page: the lists key videos, articles and books by slug, and
      // the series and influencers members recommended by `rec-<id>`.
      href: talk
        ? itemHref('/charlas?tab=externas', row.slug)
        : row.kind === 'COURSE'
          ? `/cursos/${encodeURIComponent(row.slug)}`
          : row.kind === 'BOOK'
            ? // An article can have the same slug, so the link names the tab.
              itemHref('/lectura?tab=libros', row.slug)
            : itemHref(
                config.href,
                row.kind === 'SERIES' || row.kind === 'INFLUENCER' ? `rec-${row.id}` : row.slug,
              ),
      ...(row.url && row.kind !== 'VIDEO' && { url: row.url }),
      ...(row.kind === 'VIDEO'
        ? {
            media: {
              type: 'youtube' as const,
              videoId: row.slug,
              ...(row.durationSeconds && { durationSeconds: row.durationSeconds }),
            },
            mark: { contentType: 'video' as const, contentId: row.slug },
          }
        : shape && row.imageUrl
          ? { media: { type: 'image' as const, src: row.imageUrl, shape } }
          : {}),
      ...(row.kind === 'ARTICLE' && {
        mark: { contentType: 'article' as const, contentId: row.slug },
      }),
    };
  });
};

/** Learning platforms recommended on /cursos, from the day they were listed. */
const learningPlatformItems = (): FeedItem[] =>
  learningPlatforms.map((platform) => ({
    id: `plataforma-${platform.name}`,
    kind: 'curso',
    tag: 'plataforma',
    day: platform.addedOn,
    sortKey: platform.addedOn,
    title: platform.name,
    meta: platform.pricing,
    description: platform.description,
    href: '/cursos#plataformas',
    url: platform.url,
    media: { type: 'image', src: platform.logo, shape: 'logo' },
  }));

/** A WhatsApp name as the site shows it: the linked profile's name, or the name in the chat. */
const memberName = (member: string, profiles: Record<string, { name: string }>) =>
  profiles[member]?.name ?? member;

const listNames = (names: string[]) => {
  const unique = [...new Set(names)];
  const shown = unique.slice(0, 3).join(', ');
  return unique.length > 3 ? `${shown} y ${unique.length - 3} más` : shown;
};

/** Consejos taken out of the conversations, one entry per conversation they came from. */
const extractedConsejoItems = async (): Promise<FeedItem[]> => {
  const [consejos, profiles] = await Promise.all([
    visibleExtractedConsejos(),
    getIdentityMap('whatsapp'),
  ]);
  const byConversation = new Map<string, typeof consejos>();
  for (const consejo of consejos) {
    const { hash } = consejo.conversation;
    byConversation.set(hash, [...(byConversation.get(hash) ?? []), consejo]);
  }
  return [...byConversation.values()]
    .sort((a, b) => b[0].conversation.date.localeCompare(a[0].conversation.date))
    .slice(0, PER_SOURCE)
    .map((group) => {
      const [first] = group;
      const names = listNames(group.map(({ member }) => memberName(member, profiles)));
      return {
        id: `consejos-${first.conversation.hash}`,
        kind: 'consejo' as const,
        day: first.conversation.date,
        sortKey: first.conversation.date,
        title:
          group.length === 1
            ? excerpt(first.content, 90)
            : `${group.length} consejos de "${first.conversation.title}"`,
        meta: names,
        description: group.length === 1 ? undefined : excerpt(first.content, 160),
        href: group.length === 1 ? `/consejos/${first.id}` : '/consejos',
      };
    });
};

/** Moments of the group's technology opinion timelines, one entry per conversation. */
const opinionItems = (): FeedItem[] => {
  const byConversation = new Map<
    string,
    { date: string; title: string; technologies: { slug: string; name: string; text: string }[] }
  >();
  for (const tech of technologyTimelines)
    for (const opinion of tech.opinions) {
      const { hash, title } = opinion.conversation;
      const group = byConversation.get(hash) ?? { date: opinion.date, title, technologies: [] };
      group.technologies.push({ slug: tech.slug, name: tech.name, text: opinion.text });
      byConversation.set(hash, group);
    }
  return [...byConversation.entries()]
    .sort(([, a], [, b]) => b.date.localeCompare(a.date))
    .slice(0, PER_SOURCE)
    .map(([hash, group]) => {
      const [first] = group.technologies;
      const names = group.technologies.map(({ name }) => name);
      return {
        id: `opinion-${hash}`,
        kind: 'opinion' as const,
        day: group.date,
        sortKey: group.date,
        title: `Qué opina el grupo de ${listNames(names)}`,
        meta: group.title,
        description: excerpt(first.text, 180),
        href: `/conversaciones/opiniones#${first.slug}`,
      };
    });
};

/** Testimonials taken out of the conversations: what the community meant to someone. */
const extractedTestimonialItems = async (): Promise<FeedItem[]> => {
  const profiles = await getIdentityMap('whatsapp');
  return [...extractedTestimonials]
    .sort((a, b) => b.conversation.date.localeCompare(a.conversation.date))
    .slice(0, PER_SOURCE)
    .map((testimonial) => ({
      id: `testimonio-${testimonial.id}`,
      kind: 'testimonio' as const,
      day: testimonial.conversation.date,
      sortKey: testimonial.conversation.date,
      title: `${memberName(testimonial.member, profiles)} contó qué le dejó la comunidad`,
      description: excerpt(testimonial.content, 160),
      href: '/testimonios',
    }));
};

const badgeItems = async (): Promise<FeedItem[]> => {
  const awards = await prisma.userBadge.findMany({
    where: { user: ACTIVE_USER },
    orderBy: { awardedAt: 'desc' },
    take: PER_SOURCE,
    select: {
      id: true,
      awardedAt: true,
      user: { select: { id: true, name: true } },
      badge: { select: { name: true, description: true } },
    },
  });
  return awards.map((award) => ({
    id: `insignia-${award.id}`,
    kind: 'insignia',
    day: toFeedDay(award.awardedAt),
    sortKey: award.awardedAt.toISOString(),
    title: `${award.user.name} ganó la insignia "${award.badge.name}"`,
    description: award.badge.description,
    href: `/perfil/${award.user.id}`,
  }));
};

const blogItems = async (): Promise<FeedItem[]> => {
  const posts = await prisma.blogPost.findMany({
    where: { status: 'APPROVED' },
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    take: PER_SOURCE,
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      publishedAt: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });
  return posts.map((post) => {
    const published = post.publishedAt ?? post.createdAt;
    return {
      id: `blog-${post.id}`,
      kind: 'blog',
      day: toFeedDay(published),
      sortKey: published.toISOString(),
      title: post.title,
      description: excerpt(post.summary, 180),
      meta: `por ${post.author.name}`,
      href: `/blog/${post.slug}`,
    };
  });
};

const buildFeed = cached(
  'feed',
  async (): Promise<FeedItem[]> => {
    const sources = await Promise.all([
      eventItems(),
      talkItems(),
      galleryItems(),
      setupItems(),
      projectItems(),
      conversationItems(),
      changelogItems(),
      firstContributionItems(),
      forumItems(),
      adviceItems(),
      announcementItems(),
      newsItems(),
      testimonialItems(),
      workPlaceItems(),
      jobOfferItems(),
      memberItems(),
      recommendationItems(),
      learningPlatformItems(),
      extractedConsejoItems(),
      opinionItems(),
      extractedTestimonialItems(),
      badgeItems(),
      blogItems(),
    ]);
    const hidden = new Set(
      (await prisma.hiddenFeedItem.findMany({ select: { itemId: true } })).map(
        ({ itemId }) => itemId,
      ),
    );
    return sources
      .flat()
      .filter((item) => !hidden.has(item.id))
      .sort((a, b) => b.day.localeCompare(a.day) || b.sortKey.localeCompare(a.sortKey))
      .slice(0, MAX_ITEMS);
  },
  { models: FEED_MODELS },
);

/** What's been going on in the community lately, from every corner of the site, newest first. */
export const fetchFeed = async (): Promise<FeedItem[]> =>
  (await buildFeed()).map((item) =>
    item.thumbs
      ? {
          ...item,
          thumbs: item.thumbs.map(({ id, src }) => ({ id, src: signGallerySrc(src).url })),
        }
      : item,
  );

/** What the admins took off the feed, newest first, for /admin/feed. */
export const listHiddenFeedItems = () =>
  prisma.hiddenFeedItem.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      itemId: true,
      title: true,
      href: true,
      createdAt: true,
      hiddenBy: { select: { name: true } },
    },
  });
