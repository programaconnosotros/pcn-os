import type { Prisma } from '@/generated/prisma/client';
import prisma from '@/lib/prisma';
import { cached } from '@/lib/cache';

// Lecturas del blog comunitario (/blog, /blog/[slug], /blog/mis-articulos y /admin/blog).
// Solo seleccionan campos públicos de autor (nunca email ni secretos).

export const PUBLIC_BLOG_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  tags: true,
  coverImageUrl: true,
  readingMinutes: true,
  publishedAt: true,
  createdAt: true,
  author: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
} as const satisfies Prisma.BlogPostSelect;

export const PUBLIC_BLOG_DETAIL_SELECT = {
  ...PUBLIC_BLOG_LIST_SELECT,
  content: true,
  status: true,
  reviewNote: true,
  updatedAt: true,
  authorId: true,
  reviewedAt: true,
} as const satisfies Prisma.BlogPostSelect;

export const REVIEW_BLOG_SELECT = {
  ...PUBLIC_BLOG_DETAIL_SELECT,
  reviewedBy: {
    select: {
      id: true,
      name: true,
    },
  },
} as const satisfies Prisma.BlogPostSelect;

export type PublishedBlogListItem = Prisma.BlogPostGetPayload<{
  select: typeof PUBLIC_BLOG_LIST_SELECT;
}>;

export type BlogPostDetail = Prisma.BlogPostGetPayload<{
  select: typeof PUBLIC_BLOG_DETAIL_SELECT;
}>;

export type ReviewBlogPost = Prisma.BlogPostGetPayload<{
  select: typeof REVIEW_BLOG_SELECT;
}>;

/** Lista cacheada de artículos aprobados, del más reciente al más antiguo. */
export const listPublishedBlogPosts = cached(
  'published-blog-posts',
  () =>
    prisma.blogPost.findMany({
      where: { status: 'APPROVED' },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: PUBLIC_BLOG_LIST_SELECT,
    }),
  { models: ['BlogPost', 'User'] },
);

/** Obtiene un artículo por slug. Los borradores/pendientes/rechazados solo los ve su autor o un admin. */
export async function getBlogPostForViewer(
  slug: string,
  viewer: { id: string; isAdmin: boolean } | null,
): Promise<BlogPostDetail | null> {
  const post = await prisma.blogPost.findUnique({
    where: { slug },
    select: PUBLIC_BLOG_DETAIL_SELECT,
  });
  if (!post) return null;
  if (post.status === 'APPROVED') return post;
  if (!viewer) return null;
  if (viewer.isAdmin || viewer.id === post.authorId) return post;
  return null;
}

/** Artículos propios de un usuario, para /blog/mis-articulos. */
export const listMyBlogPosts = (authorId: string) =>
  prisma.blogPost.findMany({
    where: { authorId },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    select: PUBLIC_BLOG_DETAIL_SELECT,
  });

/** Cola de revisión para /admin/blog: pendientes primero, luego publicados y rechazados. */
export async function listBlogPostsForReview(): Promise<ReviewBlogPost[]> {
  const posts = await prisma.blogPost.findMany({
    orderBy: [{ createdAt: 'desc' }],
    select: REVIEW_BLOG_SELECT,
  });
  const rank = { PENDING: 0, APPROVED: 1, REJECTED: 2 } as const;
  return posts.sort((a, b) => rank[a.status] - rank[b.status]);
}

/** Cantidad de artículos pendientes de revisión (solo para mostrar el badge a admins). */
export const countPendingBlogPosts = () =>
  prisma.blogPost.count({
    where: { status: 'PENDING' },
  });

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Argentina/Buenos_Aires',
});

export const formatBlogDate = (date: Date) => dateFormatter.format(new Date(date));
