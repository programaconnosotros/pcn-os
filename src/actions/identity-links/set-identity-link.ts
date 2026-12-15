'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { setExtractedThreadsAuthor } from '@/lib/forum';
import { lockUser } from '@/lib/user-lock';
import { requireAdmin } from '@/lib/admin';
import { members } from '@/data/whatsapp-conversations/members';
import { articleAuthors } from '@/app/(platform)/lectura/articles';
import { IDENTITY_SOURCES, type IdentitySource } from '@/lib/identity-links';
import { HISTORIA_PEOPLE } from '@/components/historia/people';
import { videoSpeakers } from '@/components/videos/videos';
import { courseTeachers } from '@/app/(platform)/cursos/courses';
import { getAllCourses, getArticles, getVideos } from '@/lib/recommendations';

const memberNames = new Set(members.map((member) => member.name));
const historiaNames = new Set<string>(HISTORIA_PEOPLE);
const GITHUB_LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

/** Whether the site knows `name` from `source`: a member, an author, a speaker… */
const isKnownName = async (source: IdentitySource, name: string) => {
  switch (source) {
    case 'whatsapp':
      return memberNames.has(name);
    case 'articulos':
      return (await getArticles()).some((article) => articleAuthors(article).includes(name));
    case 'historia':
      return historiaNames.has(name);
    case 'videos':
      return (await getVideos()).some((video) => videoSpeakers(video).includes(name));
    case 'cursos':
      return (await getAllCourses()).some((course) => courseTeachers(course).includes(name));
    default:
      return GITHUB_LOGIN.test(name);
  }
};

const REVALIDATED_PAGE = {
  whatsapp: '/conversaciones',
  github: '/desarrollo',
  articulos: '/lectura',
  historia: '/historia',
  videos: '/videos',
  cursos: '/cursos',
};

const linkSchema = z.object({
  source: z.enum(IDENTITY_SOURCES),
  externalName: z.string().min(1).max(100),
  userId: z.string().min(1).nullable(),
});

/**
 * Links a WhatsApp member, a GitHub login, an article author, a person mentioned in /historia or
 * someone credited in a video or a course to a platform user, or unlinks it when `userId` is null. Admins only.
 */
export const setIdentityLink = async (input: z.input<typeof linkSchema>) => {
  await requireAdmin();

  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  }
  const { source, externalName, userId } = parsed.data;
  if (!(await isKnownName(source, externalName))) throw new Error('Nombre desconocido');

  if (userId) {
    // A deactivated account is kept as a row, but nothing is linked to it any more. Checked here
    // to answer early, and again inside the transaction, with the row locked.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { deactivatedAt: true },
    });
    if (!user || user.deactivatedAt) throw new Error('Usuario no encontrado');
  }

  const key = { source_externalName: { source, externalName } };
  // The forum threads extracted from this member's conversations follow the link, in the same
  // transaction: they belong to the linked user, and to nobody once it is unlinked. Only those
  // (extractedId set) and only that name: a thread somebody wrote is never touched.
  const extractedThreads = { extractedMember: externalName };
  const previous = await prisma.$transaction(async (tx) => {
    if (userId) {
      // The account can't be deactivated between this check and the writes below.
      const user = await lockUser(tx, userId);
      if (!user || user.deactivatedAt) throw new Error('Usuario no encontrado');
    }
    const previous = await tx.identityLink.findUnique({ where: key, select: { userId: true } });
    if (userId) {
      await tx.identityLink.upsert({
        where: key,
        create: { source, externalName, userId },
        update: { userId },
      });
      if (source === 'whatsapp') {
        await setExtractedThreadsAuthor(tx, extractedThreads, userId);
      }
      return previous;
    }
    // Unlinking clears the threads only when it really removed a link: a link somebody else
    // created in the meantime keeps its threads.
    const { count } = await tx.identityLink.deleteMany({ where: { source, externalName } });
    if (count > 0 && source === 'whatsapp') {
      await setExtractedThreadsAuthor(tx, extractedThreads, null);
    }
    return previous;
  });

  revalidatePath('/vinculos');
  revalidatePath(REVALIDATED_PAGE[source]);
  if (source === 'whatsapp') revalidatePath('/foro', 'layout');
  for (const id of new Set([previous?.userId, userId])) {
    if (id) revalidatePath(`/perfil/${id}`);
  }

  return { success: true };
};
