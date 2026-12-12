'use server';

import prisma from '@/lib/prisma';
import { cached } from '@/lib/cache';
import { visibleGalleryItem } from '@/lib/gallery';
import { PUBLISHED_EVENT } from '@/lib/event-visibility';

const listEvents = cached(
  'events',
  () =>
    prisma.event.findMany({
      where: PUBLISHED_EVENT,
      orderBy: { date: 'desc' },
      include: {
        _count: {
          select: {
            registrations: { where: { cancelledAt: null } },
            galleryItems: { where: visibleGalleryItem },
            talks: true,
          },
        },
      },
    }),
  { models: ['Event', 'EventRegistration', 'GalleryItem', 'Talk'] },
);

/** Every event that wasn't deleted, newest first, with its counts. Cached. */
export const fetchEvents = async () => listEvents();
