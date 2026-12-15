import { cached } from '@/lib/cache';
import prisma from '@/lib/prisma';

/**
 * Every open offer of /empleos, newest first, with who posted them. No cap: the page counts them
 * and searches all of them (it mounts them a page at a time). Only offers a member posted:
 * rows from before the board (seed or test data, without an author) stay out.
 */
export const listOpenJobOffers = cached(
  'job-offers',
  () =>
    prisma.jobOffers.findMany({
      where: { available: true, authorId: { not: null }, author: { deactivatedAt: null } },
      orderBy: { createdAt: 'desc' },
      include: { author: { select: { id: true, name: true, image: true } } },
    }),
  { models: ['JobOffers', 'User'] },
);

export type JobOfferWithAuthor = Awaited<ReturnType<typeof listOpenJobOffers>>[number];
