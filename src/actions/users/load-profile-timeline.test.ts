import { getProfileTimeline } from '@/app/(platform)/perfil/[id]/profile-data';
import { getAdminUser } from '@/lib/admin';
import { TIMELINE_PAGE_SIZE } from '@/lib/profile-timeline-page';
import { prismaMock } from '@/test/prisma';
import { loadProfileTimeline } from './load-profile-timeline';

jest.mock('@/app/(platform)/perfil/[id]/profile-data', () => ({ getProfileTimeline: jest.fn() }));
jest.mock('@/lib/admin', () => ({ getAdminUser: jest.fn() }));

const timeline = Array.from({ length: TIMELINE_PAGE_SIZE + 5 }, (_, i) => ({
  id: `t${i}`,
  kind: 'consejo' as const,
  day: '2024-03-05',
  title: `Consejo ${i}`,
}));

describe('loadProfileTimeline', () => {
  beforeEach(() => {
    jest.mocked(getAdminUser).mockResolvedValue(null);
    jest.mocked(getProfileTimeline).mockResolvedValue(timeline);
    prismaMock.user.findUnique.mockResolvedValue({ deactivatedAt: null } as never);
  });

  it('returns the page after the offset with the total', async () => {
    const page = await loadProfileTimeline({ userId: 'u1', offset: TIMELINE_PAGE_SIZE });

    expect(page.items.map(({ id }) => id)).toEqual(
      timeline.slice(TIMELINE_PAGE_SIZE).map(({ id }) => id),
    );
    expect(page.total).toBe(TIMELINE_PAGE_SIZE + 5);
    expect(getProfileTimeline).toHaveBeenCalledWith('u1', false);
  });

  it('includes what only admins see when an admin reads it', async () => {
    jest.mocked(getAdminUser).mockResolvedValue({ id: 'admin' } as never);
    await loadProfileTimeline({ userId: 'u1', offset: 0 });

    expect(getProfileTimeline).toHaveBeenCalledWith('u1', true);
  });

  it('returns nothing for a missing or deactivated account', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    expect(await loadProfileTimeline({ userId: 'nope', offset: 0 })).toEqual({
      items: [],
      total: 0,
    });

    prismaMock.user.findUnique.mockResolvedValueOnce({ deactivatedAt: new Date() } as never);
    expect(await loadProfileTimeline({ userId: 'u1', offset: 0 })).toEqual({ items: [], total: 0 });
    expect(getProfileTimeline).not.toHaveBeenCalled();
  });

  it('rejects input it does not expect', async () => {
    await expect(loadProfileTimeline({ userId: '', offset: 0 })).rejects.toThrow();
    await expect(loadProfileTimeline({ userId: 'u1', offset: -1 })).rejects.toThrow();
  });
});
