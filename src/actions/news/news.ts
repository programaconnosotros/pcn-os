'use server';

import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { newsSchema, type NewsInput } from '@/schemas/news-schema';

// News is written by admins only (today, through the MCP server: it runs these as its admin).
// Every write expires the cached feed on its own (src/lib/prisma.ts), so nothing to revalidate.

const requireAdmin = async () => {
  const session = await getCurrentSession();
  if (!session) throw new Error('No autorizado');
  if (session.user.role !== 'ADMIN') throw new Error('No tenés permisos para publicar noticias');
  return session;
};

const newsId = z.string().min(1).max(100);

export const createNews = async (input: NewsInput) => {
  const session = await requireAdmin();
  const data = newsSchema.parse(input);
  const news = await prisma.news.create({
    data: { ...data, authorId: session.user.id },
    select: { id: true, published: true },
  });
  return news;
};

export const updateNews = async (id: string, input: NewsInput) => {
  await requireAdmin();
  const data = newsSchema.parse(input);
  await prisma.news.update({ where: { id: newsId.parse(id) }, data, select: { id: true } });
};

export const deleteNews = async (id: string) => {
  await requireAdmin();
  await prisma.news.delete({ where: { id: newsId.parse(id) }, select: { id: true } });
};
