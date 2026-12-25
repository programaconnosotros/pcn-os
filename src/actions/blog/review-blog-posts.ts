'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import prisma from '@/lib/prisma';
import {
  BLOG_REVIEW_QUEUE_PATH,
  blogReviewNoteSchema,
  blogSocialChannelSchema,
  buildSocialDraftFromBlog,
} from '@/schemas/blog-schema';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://programaconnosotros.com';
const idSchema = z.string().trim().min(1).max(100);

type ActionResult = { success: true } | { success: false; error: string };
type SocialDraftResult =
  { success: true; socialPostId: string } | { success: false; error: string };

const loadBlogPost = async (id: unknown) => {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  return prisma.blogPost.findUnique({
    where: { id: parsed.data },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      tags: true,
      coverImageUrl: true,
      status: true,
      authorId: true,
      publishedAt: true,
      author: { select: { name: true } },
    },
  });
};

const NOT_FOUND = { success: false as const, error: 'Artículo no encontrado' };

/** Aprueba y publica un artículo del blog. Solo admins. */
export async function approveBlogPost(id: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const post = await loadBlogPost(id);
  if (!post) return NOT_FOUND;
  if (post.status === 'APPROVED') return { success: true };

  const now = new Date();
  await prisma.blogPost.update({
    where: { id: post.id },
    data: {
      status: 'APPROVED',
      reviewNote: null,
      reviewedById: admin.id,
      reviewedAt: now,
      publishedAt: post.publishedAt ?? now,
    },
    select: { id: true, slug: true, title: true, status: true, publishedAt: true },
  });

  await prisma.notification.create({
    data: {
      type: 'blog_post_approved',
      title: '¡Tu artículo fue publicado!',
      message: `"${post.title}" ya está disponible en /blog/${post.slug}.`,
      userId: post.authorId,
      metadata: JSON.stringify({ blogPostId: post.id, slug: post.slug }),
    },
  });

  revalidatePath('/blog');
  revalidatePath(`/blog/${post.slug}`);
  revalidatePath('/blog/mis-articulos');
  revalidatePath(BLOG_REVIEW_QUEUE_PATH);
  return { success: true };
}

/** Rechaza o despublica un artículo dejando una nota opcional para el autor. Solo admins. */
export async function rejectBlogPost(id: unknown, note?: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const post = await loadBlogPost(id);
  if (!post) return NOT_FOUND;

  const parsedNote = blogReviewNoteSchema.safeParse(note);
  if (!parsedNote.success) {
    return { success: false, error: parsedNote.error.issues[0]?.message ?? 'Nota inválida' };
  }

  const wasApproved = post.status === 'APPROVED';
  await prisma.blogPost.update({
    where: { id: post.id },
    data: {
      status: 'REJECTED',
      reviewNote: parsedNote.data,
      reviewedById: admin.id,
      reviewedAt: new Date(),
    },
  });

  const feedback = parsedNote.data ? ` Comentario: ${parsedNote.data}` : '';
  await prisma.notification.create({
    data: {
      type: 'blog_post_rejected',
      title: wasApproved
        ? 'Tu artículo fue retirado del blog'
        : 'Tu artículo necesita cambios antes de publicarse',
      message: `"${post.title}".${feedback} Podés editarlo desde /blog/mis-articulos.`,
      userId: post.authorId,
      metadata: JSON.stringify({ blogPostId: post.id, slug: post.slug }),
    },
  });

  revalidatePath('/blog');
  revalidatePath(`/blog/${post.slug}`);
  revalidatePath('/blog/mis-articulos');
  revalidatePath(BLOG_REVIEW_QUEUE_PATH);
  return { success: true };
}

/**
 * Crea un borrador en /admin/redes (SocialPost) a partir de un artículo aprobado, para que el
 * equipo pueda revisarlo y difundirlo en LinkedIn o Instagram. Solo admins.
 */
export async function createSocialDraftFromBlogPost(
  id: unknown,
  channel: unknown,
): Promise<SocialDraftResult> {
  const admin = await requireAdmin();
  const parsedChannel = blogSocialChannelSchema.safeParse(channel);
  if (!parsedChannel.success) {
    return { success: false, error: 'Elegí un canal válido' };
  }

  const post = await loadBlogPost(id);
  if (!post) return NOT_FOUND;
  if (post.status !== 'APPROVED') {
    return { success: false, error: 'Primero aprobá el artículo antes de difundirlo en redes' };
  }

  const text = buildSocialDraftFromBlog({
    title: post.title,
    summary: post.summary,
    slug: post.slug,
    authorName: post.author.name,
    tags: post.tags,
    siteUrl: SITE_URL,
    channel: parsedChannel.data,
  });

  const created = await prisma.socialPost.create({
    data: {
      channel: parsedChannel.data,
      title: `Blog: ${post.title}`.slice(0, 120),
      text,
      images: [],
      status: 'DRAFT',
      createdById: admin.id,
    },
    select: { id: true },
  });

  revalidatePath('/admin/redes');
  return { success: true, socialPostId: created.id };
}
