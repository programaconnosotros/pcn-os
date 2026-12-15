'use server';

import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { DEACTIVATED_EMAIL_DOMAIN, DEACTIVATED_NAME, DEACTIVATION_PHRASE } from '@/lib/active-user';
import { lockEvent, notifyPromotions, promoteFromWaitlist } from '@/lib/event-waitlist';
import { hashPassword } from '@/lib/password';
import prisma from '@/lib/prisma';
import { setExtractedThreadsAuthor } from '@/lib/forum';
import { lockUser } from '@/lib/user-lock';
import { enforceRateLimit } from '@/lib/rate-limit';
import { deleteCurrentSession } from '@/lib/session';

const inputSchema = z.object({
  password: z.string().min(1, 'Ingresá tu contraseña.').max(200),
  confirmation: z.string().max(50),
});

type Result = { success: true } | { success: false; error: string };

/**
 * Leaves every upcoming event the person signed up or is waiting for, handing their spot to whoever
 * is next on the waitlist, like a regular cancellation would.
 */
const leaveUpcomingEvents = async (userId: string) => {
  const now = new Date();
  const upcoming = { OR: [{ endDate: { gt: now } }, { endDate: null, date: { gt: now } }] };
  await prisma.eventWaitlistEntry.updateMany({
    where: { userId, cancelledAt: null, promotedAt: null },
    data: { cancelledAt: now },
  });
  const registrations = await prisma.eventRegistration.findMany({
    where: { userId, cancelledAt: null, event: upcoming },
    select: { id: true, eventId: true },
  });

  for (const registration of registrations) {
    const outcome = await prisma.$transaction(async (tx) => {
      const event = await lockEvent(tx, registration.eventId);
      await tx.eventRegistration.update({
        where: { id: registration.id },
        data: { cancelledAt: new Date() },
      });
      return event ? { event, promoted: await promoteFromWaitlist(tx, event) } : null;
    });
    if (outcome?.promoted.length) await notifyPromotions(outcome.event, outcome.promoted);
    revalidatePath(`/eventos/${registration.eventId}`);
  }
};

/**
 * The signed-in person deactivates their own account (a soft delete). The User row stays so what
 * they published keeps working, but it's anonymized, can't sign in again and frees the email for a
 * new account. The places they were tagged in (photos, projects, talks, articles, events) stay up:
 * only the link to them goes, and names typed as plain text there remain. The forum threads
 * extracted from the conversations go back to having no author; the ones they wrote stay, signed
 * by the deactivated account.
 */
export const deactivateAccount = async (input: z.infer<typeof inputSchema>): Promise<Result> => {
  const session = await getCurrentSession();
  if (!session) throw new Error('Debes estar autenticado');
  // Same budget as other password and code checks, so it can't be used to guess the password.
  await enforceRateLimit('verifyCode');

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }
  if (parsed.data.confirmation.trim().toLowerCase() !== DEACTIVATION_PHRASE) {
    return { success: false, error: `Escribí "${DEACTIVATION_PHRASE}" para confirmar.` };
  }

  const userId = session.user.id;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: false },
  });
  if (!user) throw new Error('Usuario no encontrado');
  if (user.role === 'ADMIN') {
    return {
      success: false,
      error: 'Una cuenta admin no se puede desactivar: pedile a otro admin que te quite el rol.',
    };
  }
  if (!(await bcrypt.compare(parsed.data.password, user.password))) {
    return { success: false, error: 'La contraseña no es correcta.' };
  }

  await leaveUpcomingEvents(userId);

  const where = { userId };
  // Nobody knows it: the account can't be signed into again. Hashed before the transaction opens.
  const password = await hashPassword(randomBytes(32).toString('base64url'));
  await prisma.$transaction(async (tx) => {
    // Linking an identity to this account waits for the deactivation, and the other way round.
    await lockUser(tx, userId);
    // Tags and memberships: the photo, project, talk or event stays, the link to the person goes.
    await tx.galleryItemTag.deleteMany({ where });
    await tx.articleAuthor.deleteMany({ where });
    await tx.eventOrganizer.deleteMany({ where });
    await tx.projectMember.updateMany({ where, data: { userId: null } });
    await tx.talkSpeaker.updateMany({ where, data: { userId: null } });
    await tx.talkProposalSpeaker.updateMany({ where, data: { userId: null } });
    await tx.eventFlyerDesigner.updateMany({ where, data: { userId: null } });
    await tx.identityLink.deleteMany({ where });
    // The threads extracted from their conversations go back to having no author.
    await setExtractedThreadsAuthor(tx, { authorId: userId }, null);
    await tx.userBadge.deleteMany({ where });
    // Their reactions and personal lists.
    await tx.like.deleteMany({ where });
    await tx.commentLike.deleteMany({ where });
    await tx.forumPostLike.deleteMany({ where });
    await tx.forumCommentLike.deleteMany({ where });
    await tx.setupLike.deleteMany({ where });
    await tx.contentMark.deleteMany({ where });
    await tx.notification.deleteMany({ where });
    // Profile data.
    await tx.userLanguage.deleteMany({ where });
    await tx.userStackItem.deleteMany({ where });
    await tx.userPosition.deleteMany({ where });
    await tx.twoFactorChallenge.deleteMany({ where });
    await tx.user.update({
      where: { id: userId },
      data: {
        deactivatedAt: new Date(),
        name: DEACTIVATED_NAME,
        email: `${userId}@${DEACTIVATED_EMAIL_DOMAIN}`,
        password,
        emailVerified: false,
        role: 'REGULAR',
        isAmbassador: false,
        isCofounder: false,
        phoneNumber: null,
        image: null,
        countryOfOrigin: null,
        province: null,
        xAccountUrl: null,
        linkedinUrl: null,
        gitHubUrl: null,
        instagramUrl: null,
        youtubeUrl: null,
        twitchUrl: null,
        kickUrl: null,
        slogan: null,
        jobTitle: null,
        enterprise: null,
        career: null,
        studyPlace: null,
        specialties: [],
        operatingSystems: [],
        favoriteIde: null,
        twoFactorSecret: null,
        twoFactorEnabledAt: null,
        twoFactorRecoveryCodes: [],
        twoFactorLastStep: null,
      },
    });
    // Logged out everywhere, this browser included (its cookie goes below).
    await tx.session.deleteMany({ where });
    // And off the MCP server, if it was an admin who connected Claude.
    await tx.oAuthToken.deleteMany({ where });
    await tx.oAuthAuthorizationCode.deleteMany({ where });
  });

  await deleteCurrentSession();
  revalidatePath('/', 'layout');
  return { success: true };
};
