'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import prisma from '@/lib/prisma';
import { notifyEveryone } from '@/actions/notifications/notify-users';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  importedJobOfferSchema,
  jobOfferSchema,
  sourceUrlSchema,
  type ImportedJobOfferInput,
  type JobOfferInput,
} from '@/schemas/job-offer-schema';

const idSchema = z.string().min(1).max(64);

const requireUser = async () => {
  const session = await getCurrentSession();
  if (!session) throw new Error('Debes estar autenticado');
  return session.user;
};

const firstIssue = <T>(parsed: z.ZodSafeParseResult<T>) => {
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  return parsed.data;
};

const requireAdmin = async () => {
  const user = await requireUser();
  if (user.role !== 'ADMIN') throw new Error('Solo un admin puede importar o cerrar ofertas así');
  return user;
};

const parse = (input: JobOfferInput) => firstIssue(jobOfferSchema.safeParse(input));

/** Whoever posted the offer and the admins can change, close or delete it. */
const requireOwnerOrAdmin = async (id: string) => {
  const user = await requireUser();
  const offer = await prisma.jobOffers.findUnique({
    where: { id: idSchema.parse(id) },
    select: { id: true, authorId: true },
  });
  if (!offer) throw new Error('La oferta no existe');
  if (offer.authorId !== user.id && user.role !== 'ADMIN') {
    throw new Error('Solo quien publicó la oferta puede cambiarla');
  }
  return offer;
};

/** A member posts a job offer to /empleos. */
export async function createJobOffer(input: JobOfferInput) {
  await enforceRateLimit('createContent');
  const user = await requireUser();
  const data = parse(input);
  const offer = await prisma.jobOffers.create({
    data: { ...data, available: true, authorId: user.id },
    select: { id: true, title: true, company: true },
  });
  revalidatePath('/empleos');
  await notifyEveryone(
    {
      type: 'job_offer_created',
      push: true,
      title: 'Nueva oferta de empleo',
      message: `${offer.title} en ${offer.company}.`,
      href: `/empleos?q=${encodeURIComponent(offer.title)}`,
      metadata: { jobOfferId: offer.id },
    },
    user.id,
  );
  return { id: offer.id };
}

export async function updateJobOffer(id: string, input: JobOfferInput) {
  await enforceRateLimit('editContent');
  const offer = await requireOwnerOrAdmin(id);
  await prisma.jobOffers.update({ where: { id: offer.id }, data: parse(input) });
  revalidatePath('/empleos');
}

/** Closes an offer once it's filled (it leaves the list) or opens it again. */
export async function setJobOfferAvailable(id: string, available: boolean) {
  const offer = await requireOwnerOrAdmin(id);
  await prisma.jobOffers.update({
    where: { id: offer.id },
    data: { available: z.boolean().parse(available), closedAt: available ? null : new Date() },
  });
  revalidatePath('/empleos');
}

const IMPORTED_SELECT = {
  id: true,
  title: true,
  company: true,
  sourceUrl: true,
  available: true,
  closedAt: true,
} as const;

/**
 * An admin (the assistant, through the MCP server) brings an offer from another board. The link to
 * the original posting is unique: importing it again returns the offer already there instead of a
 * copy. It doesn't notify anyone, unlike an offer a member posts.
 */
export async function importJobOffer(input: ImportedJobOfferInput) {
  const user = await requireAdmin();
  const { url, summary, ...data } = firstIssue(importedJobOfferSchema.safeParse(input));
  const existing = await prisma.jobOffers.findUnique({
    where: { sourceUrl: url },
    select: IMPORTED_SELECT,
  });
  if (existing) return { offer: existing, created: false };
  try {
    const offer = await prisma.jobOffers.create({
      data: {
        ...data,
        description: summary,
        sourceUrl: url,
        applyUrl: url,
        imported: true,
        available: true,
        authorId: user.id,
      },
      select: IMPORTED_SELECT,
    });
    revalidatePath('/empleos');
    return { offer, created: true };
  } catch (error) {
    // Two imports of the same posting at once: the other one won, return it.
    const winner = await prisma.jobOffers.findUnique({
      where: { sourceUrl: url },
      select: IMPORTED_SELECT,
    });
    if (winner) return { offer: winner, created: false };
    throw error;
  }
}

/**
 * Closes an offer, found by id or by the link to its original posting, and records when. It stays
 * in the database (off /empleos). Closing one already closed keeps its first closing date.
 */
export async function closeJobOffer(target: { id?: string; url?: string }) {
  await requireAdmin();
  const where = target.id
    ? { id: idSchema.parse(target.id) }
    : target.url
      ? { sourceUrl: firstIssue(sourceUrlSchema.safeParse(target.url)) }
      : null;
  if (!where) throw new Error('Pasá el id o la url de la oferta');
  const offer = await prisma.jobOffers.findUnique({ where, select: IMPORTED_SELECT });
  if (!offer) throw new Error('La oferta no existe');
  if (!offer.available) return { offer, alreadyClosed: true };
  const closed = await prisma.jobOffers.update({
    where: { id: offer.id },
    data: { available: false, closedAt: new Date() },
    select: IMPORTED_SELECT,
  });
  revalidatePath('/empleos');
  return { offer: closed, alreadyClosed: false };
}

export async function deleteJobOffer(id: string) {
  const offer = await requireOwnerOrAdmin(id);
  await prisma.jobOffers.delete({ where: { id: offer.id } });
  revalidatePath('/empleos');
}
