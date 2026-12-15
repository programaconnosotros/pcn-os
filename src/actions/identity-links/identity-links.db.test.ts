import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { setIdentityLink } from '@/actions/identity-links/set-identity-link';
import { members } from '@/data/whatsapp-conversations/members';
import { HISTORIA_PEOPLE } from '@/components/historia/people';
import { actAs } from '@/test/db/fixtures';
import { expiredModel, quickUser, uid, waitUntilBlocked } from '@/test/db/actions-fixtures';

// Vínculos entre identidades externas (WhatsApp, GitHub, artículos, /historia) y usuarios,
// contra Postgres real.

const linkOf = (source: string, externalName: string) =>
  prisma.identityLink.findUnique({ where: { source_externalName: { source, externalName } } });

const asAdmin = async () => {
  const admin = await quickUser({ role: 'ADMIN' });
  await actAs(admin.id);
  return admin;
};

describe('setIdentityLink', () => {
  it('links a GitHub login to a user and relinks it to another one', async () => {
    await asAdmin();
    const first = await quickUser();
    const second = await quickUser();
    const login = `dev-${uid()}`;

    await expect(
      setIdentityLink({ source: 'github', externalName: login, userId: first.id }),
    ).resolves.toEqual({ success: true });
    expect((await linkOf('github', login))?.userId).toBe(first.id);
    expect(expiredModel('IdentityLink')).toBe(true);

    await setIdentityLink({ source: 'github', externalName: login, userId: second.id });

    expect((await linkOf('github', login))?.userId).toBe(second.id);
    expect(
      await prisma.identityLink.count({ where: { source: 'github', externalName: login } }),
    ).toBe(1);
    // Se revalidan los perfiles de ambos, el anterior y el nuevo
    expect(revalidatePath).toHaveBeenCalledWith(`/perfil/${first.id}`);
    expect(revalidatePath).toHaveBeenCalledWith(`/perfil/${second.id}`);
    expect(revalidatePath).toHaveBeenCalledWith('/desarrollo');
  });

  it('unlinks with a null user, and unlinking again is a no-op', async () => {
    await asAdmin();
    const user = await quickUser();
    const login = `dev-${uid()}`;
    await setIdentityLink({ source: 'github', externalName: login, userId: user.id });

    await setIdentityLink({ source: 'github', externalName: login, userId: null });
    expect(await linkOf('github', login)).toBeNull();

    await expect(
      setIdentityLink({ source: 'github', externalName: login, userId: null }),
    ).resolves.toEqual({ success: true });
  });

  it('links known WhatsApp members, article authors and /historia people', async () => {
    await asAdmin();
    const user = await quickUser();

    await setIdentityLink({ source: 'whatsapp', externalName: members[0].name, userId: user.id });
    await setIdentityLink({ source: 'articulos', externalName: 'Addy Osmani', userId: user.id });
    await setIdentityLink({
      source: 'historia',
      externalName: HISTORIA_PEOPLE[0],
      userId: user.id,
    });

    expect(
      (await prisma.identityLink.findMany({ where: { userId: user.id } }))
        .map((link) => link.source)
        .sort(),
    ).toEqual(['articulos', 'historia', 'whatsapp']);
  });

  it.each([
    ['an unknown WhatsApp member', { source: 'whatsapp', externalName: 'Nadie Conocido' }],
    ['an unknown article author', { source: 'articulos', externalName: 'Nadie Conocido' }],
    ['an invalid GitHub login', { source: 'github', externalName: '-no-valido-' }],
    ['an unknown source', { source: 'twitter', externalName: 'alguien' }],
  ])('rejects %s without writing', async (_case, input) => {
    await asAdmin();
    const user = await quickUser();

    await expect(
      setIdentityLink({ ...input, userId: user.id } as Parameters<typeof setIdentityLink>[0]),
    ).rejects.toThrow();
    expect(await prisma.identityLink.count({ where: { userId: user.id } })).toBe(0);
  });

  it('fails for a user that does not exist, keeping the previous link', async () => {
    await asAdmin();
    const user = await quickUser();
    const login = `dev-${uid()}`;
    await setIdentityLink({ source: 'github', externalName: login, userId: user.id });

    await expect(
      setIdentityLink({ source: 'github', externalName: login, userId: 'no-existe' }),
    ).rejects.toThrow('Usuario no encontrado');
    expect((await linkOf('github', login))?.userId).toBe(user.id);
  });

  it('forbids regular users, even linking themselves', async () => {
    const user = await quickUser();
    await actAs(user.id);
    const login = `dev-${uid()}`;

    await expect(
      setIdentityLink({ source: 'github', externalName: login, userId: user.id }),
    ).rejects.toThrow('No autorizado');
    expect(await linkOf('github', login)).toBeNull();
  });

  it('is removed in cascade when the linked user is deleted', async () => {
    await asAdmin();
    const user = await quickUser();
    const login = `dev-${uid()}`;
    await setIdentityLink({ source: 'github', externalName: login, userId: user.id });

    await prisma.user.delete({ where: { id: user.id } });

    expect(await linkOf('github', login)).toBeNull();
  });
});

describe('setIdentityLink and the extracted forum threads', () => {
  const name = members[1].name;

  const thread = (data: {
    extractedMember?: string;
    extractedId?: string;
    authorId?: string;
    createdAt?: Date;
    updatedAt?: Date;
  }) =>
    prisma.forumPost.create({
      data: { title: 'Un tema', content: 'Texto', categoryId: 'forum-cat-general', ...data },
    });
  const authorOf = async (id: string) =>
    (await prisma.forumPost.findUniqueOrThrow({ where: { id } })).authorId;
  // The day of the conversation: the data migration dates the threads then.
  const WRITTEN = new Date('2026-12-02T12:00:00Z');
  const updatedAtOf = async (id: string) =>
    (await prisma.forumPost.findUniqueOrThrow({ where: { id } })).updatedAt;

  it('follows the link: assigned, moved to another user and left with no author', async () => {
    await asAdmin();
    const [first, second, writer] = [await quickUser(), await quickUser(), await quickUser()];
    const mine = await thread({
      extractedId: `auto-${uid()}`,
      extractedMember: name,
      createdAt: WRITTEN,
      updatedAt: WRITTEN,
    });
    const sameNameByHand = await thread({ extractedMember: name, authorId: writer.id });
    const handWritten = await thread({ authorId: writer.id });
    const otherName = await thread({
      extractedId: `auto-${uid()}`,
      extractedMember: members[2].name,
    });
    jest.mocked(revalidatePath).mockClear();

    await setIdentityLink({ source: 'whatsapp', externalName: name, userId: first.id });
    expect(await authorOf(mine.id)).toBe(first.id);
    // Whose thread it is changing is not an edit.
    expect(await updatedAtOf(mine.id)).toEqual(WRITTEN);
    expect(await authorOf(otherName.id)).toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith('/foro', 'layout');

    await setIdentityLink({ source: 'whatsapp', externalName: name, userId: second.id });
    expect(await authorOf(mine.id)).toBe(second.id);
    expect(await updatedAtOf(mine.id)).toEqual(WRITTEN);
    expect(await authorOf(otherName.id)).toBeNull();

    await setIdentityLink({ source: 'whatsapp', externalName: name, userId: null });
    expect(await authorOf(mine.id)).toBeNull();
    expect(await updatedAtOf(mine.id)).toEqual(WRITTEN);
    expect(await linkOf('whatsapp', name)).toBeNull();

    // Never the ones somebody wrote, nor another name's.
    expect(await authorOf(sameNameByHand.id)).toBe(writer.id);
    expect(await authorOf(handWritten.id)).toBe(writer.id);
    expect(await authorOf(otherName.id)).toBeNull();
    await prisma.forumPost.deleteMany({
      where: { id: { in: [mine.id, sameNameByHand.id, handWritten.id, otherName.id] } },
    });
  });

  it('touches no thread when unlinking a name that has no link', async () => {
    await asAdmin();
    const user = await quickUser();
    // A thread of that name that has an author although the name is not linked.
    const mine = await thread({
      extractedId: `auto-${uid()}`,
      extractedMember: name,
      authorId: user.id,
    });
    expect(await linkOf('whatsapp', name)).toBeNull();

    await setIdentityLink({ source: 'whatsapp', externalName: name, userId: null });

    expect(await authorOf(mine.id)).toBe(user.id);
    await prisma.forumPost.delete({ where: { id: mine.id } });
  });

  it('refuses a deactivated account, for any source, and leaves the threads alone', async () => {
    await asAdmin();
    const gone = await quickUser();
    await prisma.user.update({ where: { id: gone.id }, data: { deactivatedAt: new Date() } });
    const mine = await thread({ extractedId: `auto-${uid()}`, extractedMember: name });
    const login = `dev-${uid()}`;

    await expect(
      setIdentityLink({ source: 'whatsapp', externalName: name, userId: gone.id }),
    ).rejects.toThrow('Usuario no encontrado');
    await expect(
      setIdentityLink({ source: 'github', externalName: login, userId: gone.id }),
    ).rejects.toThrow('Usuario no encontrado');

    expect(await linkOf('whatsapp', name)).toBeNull();
    expect(await linkOf('github', login)).toBeNull();
    expect(await authorOf(mine.id)).toBeNull();
    await prisma.forumPost.delete({ where: { id: mine.id } });
  });

  it('leaves the threads alone when the user does not exist, and for other sources', async () => {
    await asAdmin();
    const user = await quickUser();
    const mine = await thread({ extractedId: `auto-${uid()}`, extractedMember: name });

    await expect(
      setIdentityLink({ source: 'whatsapp', externalName: name, userId: 'no-existe' }),
    ).rejects.toThrow('Usuario no encontrado');
    await setIdentityLink({ source: 'github', externalName: `dev-${uid()}`, userId: user.id });

    expect(await authorOf(mine.id)).toBeNull();
    await prisma.forumPost.delete({ where: { id: mine.id } });
  });
});

describe('setIdentityLink and a thread being edited', () => {
  it('keeps the date of an edit that lands while the thread changes hands', async () => {
    await asAdmin();
    const user = await quickUser();
    const name = members[3].name;
    const written = new Date('2026-12-02T12:00:00Z');
    const post = await prisma.forumPost.create({
      data: {
        title: 'Un tema',
        content: 'Texto',
        categoryId: 'forum-cat-general',
        extractedId: `auto-${uid()}`,
        extractedMember: name,
        createdAt: written,
        updatedAt: written,
      },
    });
    let linking: Promise<unknown> = Promise.resolve();

    // An edit in progress: it holds the row, the link request arrives, then the edit commits.
    await prisma.$transaction(async (tx) => {
      await tx.forumPost.update({ where: { id: post.id }, data: { title: 'Un tema, editado' } });
      linking = setIdentityLink({ source: 'whatsapp', externalName: name, userId: user.id });
      linking.catch(() => {});
      await waitUntilBlocked(tx);
    });
    await linking;

    const after = await prisma.forumPost.findUniqueOrThrow({ where: { id: post.id } });
    expect(after.authorId).toBe(user.id);
    expect(after.title).toBe('Un tema, editado');
    // The edit's date, not the one the thread had before it.
    expect(after.updatedAt.getTime()).toBeGreaterThan(written.getTime());
    await prisma.identityLink.deleteMany({ where: { source: 'whatsapp', externalName: name } });
    await prisma.forumPost.delete({ where: { id: post.id } });
  }, 20_000);
});

describe('setIdentityLink and an account being deactivated', () => {
  it('waits for whoever holds the user row and refuses the account once it is deactivated', async () => {
    await asAdmin();
    const user = await quickUser();
    const login = `dev-${uid()}`;
    let settled = false;
    let linking: Promise<unknown> = Promise.resolve();

    // A deactivation in progress: it holds the row, the link request arrives, then it commits.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      linking = setIdentityLink({ source: 'github', externalName: login, userId: user.id }).finally(
        () => {
          settled = true;
        },
      );
      linking.catch(() => {});
      // The link request passed its early check and is now waiting for the row.
      await waitUntilBlocked(tx);
      expect(settled).toBe(false);
      await tx.user.update({ where: { id: user.id }, data: { deactivatedAt: new Date() } });
    });

    await expect(linking).rejects.toThrow('Usuario no encontrado');
    expect(await linkOf('github', login)).toBeNull();
  }, 20_000);
});
