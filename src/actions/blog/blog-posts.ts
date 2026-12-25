'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { notifyAdmins } from '@/actions/notifications/notify-admins';
import prisma from '@/lib/prisma';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  BLOG_REVIEW_QUEUE_PATH,
  blogPostInputSchema,
  estimateReadingMinutes,
  slugifyBlogTitle,
} from '@/schemas/blog-schema';

type CreateResult =
  | { success: true; id: string; slug: string; status: 'PENDING' | 'APPROVED' }
  | { success: false; error: string };

type UpdateResult =
  | { success: true; slug: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' }
  | { success: false; error: string };

type DeleteResult = { success: true } | { success: false; error: string };

const idSchema = z.string().trim().min(1).max(100);

const findUniqueSlug = async (title: string) => {
  const base = slugifyBlogTitle(title);
  const existing = await prisma.blogPost.findUnique({
    where: { slug: base },
    select: { id: true },
  });
  if (!existing) return base;

  for (let suffix = 2; suffix <= 50; suffix++) {
    const candidate = `${base}-${suffix}`;
    const taken = await prisma.blogPost.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }

  return `${base}-${Date.now().toString(36)}`;
};

/**
 * Envía un nuevo artículo al blog de la comunidad. Cualquier miembro con sesión puede escribir:
 * su artículo queda pendiente hasta que un admin lo apruebe en /admin/blog. Los admins publican
 * directamente.
 */
export async function createBlogPost(input: unknown): Promise<CreateResult> {
  const session = await getCurrentSession();
  if (!session) return { success: false, error: 'Iniciá sesión para escribir un artículo' };

  const isAdmin = session.user.role === 'ADMIN';
  if (!isAdmin) await enforceRateLimit('blogPost');

  const parsed = blogPostInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const data = parsed.data;
  const slug = await findUniqueSlug(data.title);
  const status = isAdmin ? 'APPROVED' : 'PENDING';
  const now = new Date();

  const created = await prisma.blogPost.create({
    data: {
      slug,
      title: data.title,
      summary: data.summary,
      content: data.content,
      tags: data.tags,
      coverImageUrl: data.coverImageUrl,
      readingMinutes: estimateReadingMinutes(data.content),
      status,
      authorId: session.user.id,
      ...(isAdmin && {
        reviewedById: session.user.id,
        reviewedAt: now,
        publishedAt: now,
      }),
    },
    select: { id: true, slug: true, status: true, title: true, publishedAt: true },
  });

  if (!isAdmin) {
    await notifyAdmins({
      type: 'blog_post_pending',
      title: 'Nuevo artículo para revisar',
      message: `${session.user.name} envió "${data.title}". Revisalo en ${BLOG_REVIEW_QUEUE_PATH}.`,
      metadata: { blogPostId: created.id, slug: created.slug, userId: session.user.id },
    });
  }

  revalidatePath('/blog');
  revalidatePath('/blog/mis-articulos');
  revalidatePath(BLOG_REVIEW_QUEUE_PATH);
  return { success: true, id: created.id, slug: created.slug, status };
}

/**
 * Edita un artículo propio o (si sos admin) de cualquier miembro. Si un miembro no-admin edita
 * un artículo ya publicado o rechazado, vuelve a estado PENDING para que un admin lo revise de
 * nuevo antes de quedar visible al público.
 */
export async function updateBlogPost(id: unknown, input: unknown): Promise<UpdateResult> {
  const session = await getCurrentSession();
  if (!session) return { success: false, error: 'Iniciá sesión para editar el artículo' };

  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { success: false, error: 'Artículo inválido' };

  const existing = await prisma.blogPost.findUnique({
    where: { id: parsedId.data },
    select: { id: true, slug: true, authorId: true, status: true, publishedAt: true },
  });
  if (!existing) return { success: false, error: 'Artículo no encontrado' };

  const isAdmin = session.user.role === 'ADMIN';
  if (!isAdmin && existing.authorId !== session.user.id) {
    return { success: false, error: 'No tenés permiso para editar este artículo' };
  }

  if (!isAdmin) await enforceRateLimit('editContent');

  const parsed = blogPostInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const data = parsed.data;
  const requiresReReview = !isAdmin && existing.status !== 'PENDING';
  const nextStatus = requiresReReview ? 'PENDING' : existing.status;

  const updated = await prisma.blogPost.update({
    where: { id: existing.id },
    data: {
      title: data.title,
      summary: data.summary,
      content: data.content,
      tags: data.tags,
      coverImageUrl: data.coverImageUrl,
      readingMinutes: estimateReadingMinutes(data.content),
      status: nextStatus,
      ...(requiresReReview && {
        reviewNote: null,
        reviewedById: null,
        reviewedAt: null,
        publishedAt: null,
      }),
    },
    select: { slug: true, status: true },
  });

  if (requiresReReview) {
    await notifyAdmins({
      type: 'blog_post_pending',
      title: 'Artículo editado para re-revisar',
      message: `${session.user.name} editó "${data.title}" y espera aprobación en ${BLOG_REVIEW_QUEUE_PATH}.`,
      metadata: { blogPostId: existing.id, slug: updated.slug, userId: session.user.id },
    });
  }

  revalidatePath('/blog');
  revalidatePath(`/blog/${updated.slug}`);
  revalidatePath('/blog/mis-articulos');
  revalidatePath(BLOG_REVIEW_QUEUE_PATH);
  return { success: true, slug: updated.slug, status: updated.status };
}

/** Elimina un artículo. Solo el autor o un admin. */
export async function deleteBlogPost(id: unknown): Promise<DeleteResult> {
  const session = await getCurrentSession();
  if (!session) return { success: false, error: 'Iniciá sesión para eliminar el artículo' };

  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { success: false, error: 'Artículo inválido' };

  const existing = await prisma.blogPost.findUnique({
    where: { id: parsedId.data },
    select: { id: true, slug: true, authorId: true },
  });
  if (!existing) return { success: false, error: 'Artículo no encontrado' };

  const isAdmin = session.user.role === 'ADMIN';
  if (!isAdmin && existing.authorId !== session.user.id) {
    return { success: false, error: 'No tenés permiso para eliminar este artículo' };
  }

  await prisma.blogPost.delete({ where: { id: existing.id } });

  revalidatePath('/blog');
  revalidatePath(`/blog/${existing.slug}`);
  revalidatePath('/blog/mis-articulos');
  revalidatePath(BLOG_REVIEW_QUEUE_PATH);
  return { success: true };
}
