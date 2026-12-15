import prisma from '@/lib/prisma';
import { getOnboardingSteps } from '@/lib/onboarding';
import { quickUser, uid } from '@/test/db/actions-fixtures';

// The welcome checklist against real Postgres: which forum threads count as an introduction.

const forumStep = async (userId: string) =>
  (await getOnboardingSteps(userId)).find((step) => step.id === 'foro');

describe('getOnboardingSteps and the forum step', () => {
  it('counts the threads the member wrote, not the ones extracted from their conversations', async () => {
    const user = await quickUser();
    const thread = { title: 'Un tema', content: 'Texto', categoryId: 'forum-cat-general' };
    const extracted = await prisma.forumPost.create({
      data: { ...thread, authorId: user.id, extractedId: `auto-${uid()}` },
    });

    expect((await forumStep(user.id))?.done).toBe(false);

    const written = await prisma.forumPost.create({ data: { ...thread, authorId: user.id } });

    expect((await forumStep(user.id))?.done).toBe(true);
    await prisma.forumPost.deleteMany({ where: { id: { in: [extracted.id, written.id] } } });
  });
});
