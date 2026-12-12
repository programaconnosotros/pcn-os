import prisma from '@/lib/prisma';
import { visibleGalleryItem } from '@/lib/gallery';
import { PUBLISHED_EVENT } from '@/lib/event-visibility';

/**
 * Finds the next upcoming event that has the given shortcut slug.
 * Multiple events can share the same slug (e.g. every cowork session uses "cowork");
 * this always returns the nearest future one.
 */
export async function findNextEventByShortcut(slug: string) {
  const now = new Date();

  return prisma.event.findFirst({
    where: {
      ...PUBLISHED_EVENT,
      shortcut: slug.toLowerCase(),
      OR: [{ date: { gte: now } }, { endDate: { gte: now } }],
    },
    orderBy: { date: 'asc' },
    include: { galleryItems: { where: visibleGalleryItem, select: { src: true }, take: 1 } },
  });
}

/**
 * Converts a URL slug into a display label for fallback metadata.
 * e.g. "nextgen" → "Nextgen", "dev-meetup" → "Dev-meetup"
 */
export function slugToLabel(slug: string): string {
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}
