'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { resolveMediaRef, resolveMediaRefs } from '@/lib/media-files';
import prisma from '@/lib/prisma';
import { SOCIAL_POST_SELECT } from '@/lib/social-posts';
import {
  socialPostSchema,
  socialStatusSchema,
  type SocialPostData,
  type SocialPostInput,
  type SocialStatusInput,
} from '@/schemas/social-post-schema';

// Social media posts the team prepares (by hand or Claude through the MCP server), kept on the site
// to review them in /admin/redes. The site never posts to the networks: it keeps the text, the
// pieces and what happened to the post. Admins only.

const idSchema = z.string().min(1).max(64);
const PATH = '/admin/redes';

const firstIssue = <T>(parsed: z.ZodSafeParseResult<T>) => {
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  return parsed.data;
};

async function assertEventExists(eventId: string | null) {
  if (!eventId) return;
  const event = await prisma.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: { id: true },
  });
  if (!event) throw new Error('Evento no encontrado');
}

/** Images and PDF as ids or URLs of the site's storage, turned into checked public URLs. */
async function resolvePieces(
  data: SocialPostData,
  changed: { images: boolean; pdfUrl: boolean } = { images: true, pdfUrl: true },
) {
  return {
    images: changed.images ? await resolveMediaRefs(data.images, 'image') : data.images,
    pdfUrl: changed.pdfUrl && data.pdfUrl ? await resolveMediaRef(data.pdfUrl, 'pdf') : data.pdfUrl,
  };
}

/** Saves a new post, as a draft. */
export async function createSocialPost(input: SocialPostInput) {
  const admin = await requireAdmin();
  const data = firstIssue(socialPostSchema.safeParse(input));
  await assertEventExists(data.eventId);
  const pieces = await resolvePieces(data);
  const post = await prisma.socialPost.create({
    data: { ...data, ...pieces, status: 'DRAFT', createdById: admin.id },
    select: SOCIAL_POST_SELECT,
  });
  revalidatePath(PATH);
  return post;
}

/**
 * Changes the fields given; the rest stays. `images`, when given, replaces the whole list (its
 * order is the carousel's). Null clears an optional field.
 */
export async function updateSocialPost(id: string, changes: Partial<SocialPostInput>) {
  await requireAdmin();
  const current = await prisma.socialPost.findUnique({
    where: { id: idSchema.parse(id) },
    select: {
      id: true,
      channel: true,
      title: true,
      text: true,
      images: true,
      pdfUrl: true,
      scheduledFor: true,
      publishedUrl: true,
      eventId: true,
    },
  });
  if (!current) throw new Error('Publicación no encontrada');

  const defined = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as Partial<SocialPostInput>;
  const data = firstIssue(
    socialPostSchema.safeParse({
      ...current,
      scheduledFor: current.scheduledFor?.toISOString() ?? null,
      ...defined,
    }),
  );
  if ('eventId' in defined) await assertEventExists(data.eventId);
  const pieces = await resolvePieces(data, {
    images: 'images' in defined,
    pdfUrl: 'pdfUrl' in defined,
  });

  const post = await prisma.socialPost.update({
    where: { id: current.id },
    data: { ...data, ...pieces },
    select: SOCIAL_POST_SELECT,
  });
  revalidatePath(PATH);
  return { post, updated: Object.keys(defined) };
}

/**
 * Moves a post along: back to draft, approved (someone reviewed it), scheduled (it has a date on
 * the network, given now or already saved) or published (with the link to it, when there is one).
 * Approving keeps who did it first; scheduling or publishing a post nobody approved approves it.
 */
export async function setSocialPostStatus(id: string, input: SocialStatusInput) {
  const admin = await requireAdmin();
  const { status, scheduledFor, publishedUrl } = firstIssue(socialStatusSchema.safeParse(input));
  const current = await prisma.socialPost.findUnique({
    where: { id: idSchema.parse(id) },
    select: {
      id: true,
      scheduledFor: true,
      publishedUrl: true,
      publishedAt: true,
      approvedAt: true,
      approvedById: true,
    },
  });
  if (!current) throw new Error('Publicación no encontrada');

  const date = scheduledFor ? new Date(scheduledFor) : current.scheduledFor;
  if (status === 'SCHEDULED' && !date) throw new Error('Para programarla, pasá la fecha');

  const approval =
    status === 'DRAFT'
      ? { approvedAt: null, approvedById: null }
      : {
          approvedAt: current.approvedAt ?? new Date(),
          approvedById: current.approvedAt ? current.approvedById : admin.id,
        };

  const post = await prisma.socialPost.update({
    where: { id: current.id },
    data: {
      status,
      ...approval,
      scheduledFor: date,
      publishedUrl: publishedUrl ?? current.publishedUrl,
      publishedAt: status === 'PUBLISHED' ? (current.publishedAt ?? new Date()) : null,
    },
    select: SOCIAL_POST_SELECT,
  });
  revalidatePath(PATH);
  return post;
}
