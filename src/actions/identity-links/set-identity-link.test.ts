import { revalidatePath } from 'next/cache';
import { prismaMock } from '@/test/prisma';
import { mockCookies } from '@/test/cookies';
import { setIdentityLink } from './set-identity-link';

jest.mock('@/lib/recommendations', () => require('@/test/recommendations').mockRecommendations());

const admin = { id: 'admin-1', name: 'Admin', email: 'admin@pcn.com', role: 'ADMIN' as const };
const regular = { ...admin, id: 'user-1', role: 'REGULAR' as const };

const loginAs = (user: typeof admin | typeof regular) => {
  mockCookies({ sessionId: `session-${user.id}` });
  prismaMock.session.findUnique.mockResolvedValue({ id: 's', userId: user.id, user } as any);
};

// The link and its threads are written inside one transaction, which also reads the previous link.
const linkedBefore = (previous: { userId: string } | null) => {
  prismaMock.$transaction.mockImplementation(((fn: (_tx: unknown) => unknown) =>
    fn(prismaMock)) as any);
  prismaMock.identityLink.findUnique.mockResolvedValue(previous as any);
  prismaMock.identityLink.deleteMany.mockResolvedValue({ count: previous ? 1 : 0 });
  prismaMock.forumPost.findMany.mockResolvedValue([{ id: 'thread-1' }] as any);
  prismaMock.forumPost.findUnique.mockResolvedValue({ updatedAt: WRITTEN } as any);
};
const WRITTEN = new Date('2026-12-02T12:00:00Z');

describe('setIdentityLink', () => {
  it('only lets admins link identities', async () => {
    loginAs(regular);

    await expect(
      setIdentityLink({ source: 'github', externalName: 'octocat', userId: 'user-2' }),
    ).rejects.toThrow('No autorizado');
    expect(prismaMock.identityLink.upsert).not.toHaveBeenCalled();
  });

  it('links a GitHub login to a user', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({ source: 'github', externalName: 'octocat', userId: 'user-2' });

    expect(prismaMock.identityLink.upsert).toHaveBeenCalledWith({
      where: { source_externalName: { source: 'github', externalName: 'octocat' } },
      create: { source: 'github', externalName: 'octocat', userId: 'user-2' },
      update: { userId: 'user-2' },
    });
  });

  it('links an article author to a user', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({
      source: 'articulos',
      externalName: 'Santiago M.',
      userId: 'user-2',
    });

    expect(prismaMock.identityLink.upsert).toHaveBeenCalledWith({
      where: { source_externalName: { source: 'articulos', externalName: 'Santiago M.' } },
      create: { source: 'articulos', externalName: 'Santiago M.', userId: 'user-2' },
      update: { userId: 'user-2' },
    });
  });

  it('rejects names that did not write any article', async () => {
    loginAs(admin);

    await expect(
      setIdentityLink({ source: 'articulos', externalName: 'Alguien Inventado', userId: 'user-2' }),
    ).rejects.toThrow('Nombre desconocido');
  });

  it.each([
    ['videos', 'Boris Cherny'],
    ['cursos', 'Lydia Hallie'],
  ] as const)('links someone credited in the %s to a user', async (source, externalName) => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({ source, externalName, userId: 'user-2' });

    expect(prismaMock.identityLink.upsert).toHaveBeenCalled();
  });

  it.each(['videos', 'cursos'] as const)('rejects names the %s do not credit', async (source) => {
    loginAs(admin);

    await expect(
      setIdentityLink({ source, externalName: 'Alguien Inventado', userId: 'user-2' }),
    ).rejects.toThrow('Nombre desconocido');
  });

  it('links a person mentioned in /historia to a user', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({ source: 'historia', externalName: 'Germán Navarro', userId: 'user-2' });

    expect(prismaMock.identityLink.upsert).toHaveBeenCalledWith({
      where: { source_externalName: { source: 'historia', externalName: 'Germán Navarro' } },
      create: { source: 'historia', externalName: 'Germán Navarro', userId: 'user-2' },
      update: { userId: 'user-2' },
    });
  });

  it('rejects names /historia does not mention', async () => {
    loginAs(admin);

    await expect(
      setIdentityLink({ source: 'historia', externalName: 'Alguien Inventado', userId: 'user-2' }),
    ).rejects.toThrow('Nombre desconocido');
  });

  it('rejects WhatsApp names that are not community members', async () => {
    loginAs(admin);

    await expect(
      setIdentityLink({ source: 'whatsapp', externalName: 'Alguien Inventado', userId: 'user-2' }),
    ).rejects.toThrow('Nombre desconocido');
  });

  it('rejects invalid GitHub logins', async () => {
    loginAs(admin);

    await expect(
      setIdentityLink({ source: 'github', externalName: 'no/válido', userId: 'user-2' }),
    ).rejects.toThrow('Nombre desconocido');
  });

  it('unlinks when no user is given', async () => {
    loginAs(admin);
    linkedBefore({ userId: 'user-2' });

    await setIdentityLink({ source: 'whatsapp', externalName: 'Agustín Sánchez', userId: null });

    expect(prismaMock.identityLink.deleteMany).toHaveBeenCalledWith({
      where: { source: 'whatsapp', externalName: 'Agustín Sánchez' },
    });
  });
});

describe('setIdentityLink edge cases', () => {
  it('does not link to unknown users', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(
      setIdentityLink({ source: 'github', externalName: 'octocat', userId: 'ghost' }),
    ).rejects.toThrow('Usuario no encontrado');
    expect(prismaMock.identityLink.upsert).not.toHaveBeenCalled();
  });

  it('does not link to a deactivated account', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ deactivatedAt: new Date() } as any);

    await expect(
      setIdentityLink({ source: 'github', externalName: 'octocat', userId: 'user-2' }),
    ).rejects.toThrow('Usuario no encontrado');
    expect(prismaMock.identityLink.upsert).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('does nothing when unlinking a name that was never linked', async () => {
    loginAs(admin);
    linkedBefore(null);

    await setIdentityLink({ source: 'github', externalName: 'octocat', userId: null });

    expect(prismaMock.identityLink.upsert).not.toHaveBeenCalled();
    expect(prismaMock.forumPost.updateMany).not.toHaveBeenCalled();
  });
});

describe('setIdentityLink and the extracted forum threads', () => {
  // Each thread is handed over with the `updatedAt` it had: it is not an edit.
  const handedTo = (authorId: string | null) => ({
    where: { id: 'thread-1' },
    data: { authorId, updatedAt: WRITTEN },
  });

  it('gives the user the threads extracted from that WhatsApp name, in the same transaction', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({
      source: 'whatsapp',
      externalName: 'Agustín Sánchez',
      userId: 'user-2',
    });

    expect(prismaMock.forumPost.findMany).toHaveBeenCalledWith({
      where: { extractedMember: 'Agustín Sánchez', extractedId: { not: null } },
      select: { id: true },
    });
    expect(prismaMock.forumPost.updateMany).toHaveBeenCalledWith(handedTo('user-2'));
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith('/foro', 'layout');
  });

  it('moves them to the new user when the link changes', async () => {
    loginAs(admin);
    linkedBefore({ userId: 'user-2' });
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-3' } as any);

    await setIdentityLink({
      source: 'whatsapp',
      externalName: 'Agustín Sánchez',
      userId: 'user-3',
    });

    expect(prismaMock.forumPost.updateMany).toHaveBeenCalledWith(handedTo('user-3'));
  });

  it('leaves them with no author when the name is unlinked', async () => {
    loginAs(admin);
    linkedBefore({ userId: 'user-2' });

    await setIdentityLink({ source: 'whatsapp', externalName: 'Agustín Sánchez', userId: null });

    expect(prismaMock.forumPost.updateMany).toHaveBeenCalledWith(handedTo(null));
    expect(prismaMock.identityLink.deleteMany).toHaveBeenCalled();
  });

  it('leaves them alone when unlinking a name that has no link', async () => {
    loginAs(admin);
    linkedBefore(null);

    await setIdentityLink({ source: 'whatsapp', externalName: 'Agustín Sánchez', userId: null });

    expect(prismaMock.forumPost.updateMany).not.toHaveBeenCalled();
  });

  it('does not touch the forum for any other source', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-2' } as any);

    await setIdentityLink({ source: 'github', externalName: 'octocat', userId: 'user-2' });

    expect(prismaMock.forumPost.updateMany).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalledWith('/foro', 'layout');
  });

  it('writes nothing when the user does not exist', async () => {
    loginAs(admin);
    linkedBefore(null);
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(
      setIdentityLink({ source: 'whatsapp', externalName: 'Agustín Sánchez', userId: 'ghost' }),
    ).rejects.toThrow('Usuario no encontrado');
    expect(prismaMock.forumPost.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
