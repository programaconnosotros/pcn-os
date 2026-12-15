'use server';

import { z } from 'zod';
import { getProfileTimeline } from '@/app/(platform)/perfil/[id]/profile-data';
import { getAdminUser } from '@/lib/admin';
import prisma from '@/lib/prisma';
import { timelinePage, type TimelinePage } from '@/lib/profile-timeline-page';

const inputSchema = z.object({
  userId: z.string().min(1).max(64),
  offset: z.number().int().min(0).max(100_000),
});

/**
 * The next page of a profile's timeline, as the profile shows it: what's public to everyone, plus
 * the admin-only changelog entries when an admin is reading. Nothing for a deactivated account,
 * whose profile isn't shown.
 */
export const loadProfileTimeline = async (input: {
  userId: string;
  offset: number;
}): Promise<TimelinePage> => {
  const { userId, offset } = inputSchema.parse(input);
  const [admin, user] = await Promise.all([
    getAdminUser(),
    prisma.user.findUnique({ where: { id: userId }, select: { deactivatedAt: true } }),
  ]);
  if (!user || user.deactivatedAt) return { items: [], total: 0 };

  return timelinePage(await getProfileTimeline(userId, !!admin), offset);
};
