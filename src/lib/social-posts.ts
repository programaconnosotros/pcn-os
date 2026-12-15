import type { Prisma } from '@/generated/prisma/client';
import prisma from '@/lib/prisma';
import type { SocialChannel, SocialStatus } from '@/schemas/social-post-schema';

// The social media posts kept on the site: what /admin/redes and the MCP tools read.

const PERSON = { select: { id: true, name: true } } as const;

export const SOCIAL_POST_SELECT = {
  id: true,
  channel: true,
  title: true,
  text: true,
  images: true,
  pdfUrl: true,
  status: true,
  scheduledFor: true,
  publishedUrl: true,
  publishedAt: true,
  approvedAt: true,
  createdAt: true,
  updatedAt: true,
  event: { select: { id: true, name: true, date: true } },
  createdBy: PERSON,
  approvedBy: PERSON,
} as const satisfies Prisma.SocialPostSelect;

export type SocialPostRow = Prisma.SocialPostGetPayload<{ select: typeof SOCIAL_POST_SELECT }>;

export type SocialPostFilters = {
  status?: SocialStatus;
  channel?: SocialChannel;
  eventId?: string;
};

export const socialPostWhere = ({
  status,
  channel,
  eventId,
}: SocialPostFilters): Prisma.SocialPostWhereInput => ({
  ...(status && { status }),
  ...(channel && { channel }),
  ...(eventId && { eventId }),
});

/**
 * Upcoming first: the ones with a date, soonest first, then the ones without one, newest first.
 * Published posts read best newest first, so a list of only those goes by date, latest first.
 */
export const socialPostOrder = (
  status?: SocialStatus,
): Prisma.SocialPostOrderByWithRelationInput[] =>
  status === 'PUBLISHED'
    ? [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }]
    : [{ scheduledFor: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }];

/** Posts for /admin/redes, at most `take`, and how many there are per status. */
export async function listSocialPosts(filters: SocialPostFilters, take = 100) {
  const [posts, byStatus] = await Promise.all([
    prisma.socialPost.findMany({
      where: socialPostWhere(filters),
      orderBy: socialPostOrder(filters.status),
      select: SOCIAL_POST_SELECT,
      take,
    }),
    prisma.socialPost.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(
    byStatus.map((row) => [row.status, row._count._all]),
  ) as Partial<Record<SocialStatus, number>>;
  return { posts, counts };
}
