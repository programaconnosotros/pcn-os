import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { fetchEvents } from '@/actions/events/fetch-events';
import { fetchPublicTalks } from '@/actions/talks/fetch-public-talks';
import { WrappedStory } from '@/components/wrapped/wrapped-story';
import { extractedConsejos } from '@/data/consejos-extraidos';
import { technologyTimelines } from '@/data/opiniones-tecnologia';
import { conversations } from '@/data/whatsapp-conversations';
import { getCommunityStats } from '@/lib/community-stats';
import { fromAdvice, fromExtracted, sortByNewest } from '@/lib/consejos';
import { listAdvice } from '@/lib/consejos-server';
import { getEventCover } from '@/lib/gallery';
import { getCollaborationStats } from '@/lib/github-stats';
import { visibleExtractedConsejos } from '@/lib/hidden-consejos';
import { getIdentityMap } from '@/lib/identity-links';
import { accountStats } from '@/lib/wrapped/community';
import {
  consejoCutoff,
  consejoStats,
  handWrittenCount,
  pickFortunes,
  topicStats,
  type ConsejoInput,
} from '@/lib/wrapped/consejos';
import { conversationStats } from '@/lib/wrapped/conversations';
import { eventStats, mostAttended, talkStats } from '@/lib/wrapped/events';
import { linkStats } from '@/lib/wrapped/links';
import { opinionStats } from '@/lib/wrapped/opinions';
import { repoStats } from '@/lib/wrapped/repo';
import { buildWrappedScreens } from '@/lib/wrapped/screens';
import { WRAPPED_DESCRIPTION } from '@/lib/wrapped/share';
import { parseWrappedYear } from '@/lib/wrapped/year';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://programaconnosotros.com';

type Props = { params: Promise<{ year: string }> };

// The year and the dates are read on every request, so nothing here is prerendered.
const validYear = async (params: Props['params']) => {
  await connection();
  const year = parseWrappedYear((await params).year, new Date());
  if (year === null) notFound();
  return year;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const year = await validYear(params);
  return {
    title: `tree ~/wrapped/${year}`,
    description: WRAPPED_DESCRIPTION,
    openGraph: {
      title: `Wrapped ${year} | programaConNosotros`,
      description: WRAPPED_DESCRIPTION,
      url: `${SITE_URL}/wrapped/${year}`,
      type: 'website',
      siteName: 'programaConNosotros',
    },
    twitter: {
      card: 'summary_large_image',
      title: `Wrapped ${year} | programaConNosotros`,
      description: WRAPPED_DESCRIPTION,
    },
  };
}

// Fuera de (platform): sin sidebar ni PCN OS. Solo lee; no cuenta la visita ni escribe nada.
export default async function WrappedPage({ params }: Props) {
  const year = await validYear(params);

  const [events, talks, community, advice, profiles, visibleConsejos, github] = await Promise.all([
    fetchEvents(),
    fetchPublicTalks(),
    getCommunityStats(),
    listAdvice(),
    getIdentityMap('whatsapp'),
    visibleExtractedConsejos(),
    getCollaborationStats(),
  ]);

  // Lo que cruza al cliente son números y textos ya armados, nunca filas de la base.
  const wrappedEvents = events.map((event) => ({
    id: event.id,
    name: event.name,
    date: event.date,
    isOnline: event.isOnline,
    placeName: event.placeName,
    city: event.city,
    coverPhotoId: event.coverPhotoId,
    flyerImages: event.flyerImages,
    _count: {
      registrations: event._count.registrations,
      galleryItems: event._count.galleryItems,
    },
  }));
  const attended = mostAttended(wrappedEvents, year);
  const cover = attended ? await getEventCover(attended.id, attended.coverPhotoId) : null;

  const consejoInputs: ConsejoInput[] = extractedConsejos.map(({ member, tags, conversation }) => ({
    member,
    tags,
    date: conversation.date,
    title: conversation.title,
  }));
  const cutoff = consejoCutoff(consejoInputs, conversations, year);

  // La misma lista que arma /consejos, y el mismo día, para que el consejo cambie con el día.
  const list = sortByNewest([
    ...advice.map(fromAdvice),
    ...visibleConsejos.map((consejo) => fromExtracted(consejo, profiles)),
  ]);

  const screens = buildWrappedScreens({
    year,
    cutoff,
    events: eventStats(wrappedEvents, year),
    mostAttended: attended,
    coverUrl: cover?.covers[0]?.fullUrl ?? null,
    talks: talkStats(
      talks.map((talk) => ({
        title: talk.title,
        order: talk.order,
        createdAt: talk.createdAt,
        event: talk.event,
        manualEventTitle: talk.manualEventTitle,
        manualEventDate: talk.manualEventDate,
        manualEventLocation: talk.manualEventLocation,
        speakers: talk.speakers.map(({ speakerName }) => ({ speakerName })),
      })),
      year,
    ),
    conversations: conversationStats(conversations, year),
    topics: topicStats(consejoInputs, year),
    opinions: opinionStats(technologyTimelines, year),
    links: linkStats(conversations, year),
    consejos: consejoStats(consejoInputs, conversations, year, cutoff),
    handWritten: handWrittenCount(advice, year),
    fortunes: pickFortunes(list, year, Math.floor(Date.now() / 86_400_000)),
    accounts: accountStats(community, year),
    repo: repoStats(github, year),
  });

  return (
    <main>
      <WrappedStory screens={screens} />
    </main>
  );
}
