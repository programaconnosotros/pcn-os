import prisma from '@/lib/prisma';
import { visibleGalleryItem } from '@/lib/gallery';
import { isSiteAdmin } from '@/lib/event-permissions';

type EventUser = { id: string; role: string; isAmbassador: boolean };

/**
 * The draft events the user can edit (all of them for an admin; otherwise the ones they
 * organize or created as an ambassador), soonest first, shaped like /eventos's list. Not cached:
 * it depends on who asks.
 */
export const listEditableDrafts = async (user: EventUser | null | undefined) => {
  if (!user) return [];
  const mine = isSiteAdmin(user)
    ? {}
    : {
        OR: [
          { organizers: { some: { userId: user.id } } },
          ...(user.isAmbassador ? [{ createdById: user.id }] : []),
        ],
      };
  return prisma.event.findMany({
    where: { deletedAt: null, publishedAt: null, ...mine },
    orderBy: { date: 'asc' },
    include: {
      _count: {
        select: {
          registrations: { where: { cancelledAt: null } },
          galleryItems: { where: visibleGalleryItem },
          talks: true,
        },
      },
    },
  });
};
