import { z } from 'zod';
import prisma from '@/lib/prisma';
import { createNews, deleteNews, updateNews } from '@/actions/news/news';
import { defineTool } from '../define';
import { ToolInputError } from '../output';
import { idArg, listResult, page, pageArgs } from '../pagination';
import { PERSON_SELECT } from '../selects';

const newsFields = {
  title: z.string().min(3).max(200),
  body: z
    .string()
    .min(10)
    .max(10000)
    .describe(
      'Cuerpo en markdown: párrafos, **negrita**, *itálica*, `código`, [links](https://...), listas con "- " o "1. ", títulos con "## ", citas con "> " y bloques de código. No admite imágenes ni HTML.',
    ),
  sourceUrl: z.string().max(2048).nullable().optional().describe('Link a la fuente original.'),
  sourceName: z
    .string()
    .max(100)
    .nullable()
    .optional()
    .describe('Nombre de la fuente, por ejemplo "Blog de GitHub".'),
  published: z.boolean().describe('false la deja como borrador, fuera del feed.'),
};

const NEWS_SELECT = {
  id: true,
  title: true,
  body: true,
  sourceUrl: true,
  sourceName: true,
  published: true,
  createdAt: true,
  updatedAt: true,
  author: { select: PERSON_SELECT },
} as const;

const listNews = defineTool({
  name: 'list_news',
  title: 'Listar noticias',
  area: 'noticias',
  kind: 'read',
  description: 'Las noticias del feed, borradores incluidos, de la más nueva a la más vieja.',
  input: z.object({
    published: z.boolean().optional().describe('Solo publicadas (true) o solo borradores (false).'),
    ...page,
  }),
  handler: async ({ published, ...pagination }) => {
    const where = published === undefined ? {} : { published };
    const [items, total] = await Promise.all([
      prisma.news.findMany({
        where,
        select: NEWS_SELECT,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(pagination),
      }),
      prisma.news.count({ where }),
    ]);
    return listResult(items, total, pagination.offset);
  },
});

const createNewsTool = defineTool({
  name: 'create_news',
  title: 'Publicar una noticia',
  area: 'noticias',
  kind: 'write',
  description:
    'Publica una noticia interesante en /feed, con el cuerpo en markdown (o la deja como borrador con published=false). No avisa a nadie.',
  input: z.object({ ...newsFields, published: newsFields.published.default(true) }),
  handler: async (args) => {
    const news = await createNews(args);
    return { id: news.id, published: news.published, path: '/feed' };
  },
});

const updateNewsTool = defineTool({
  name: 'update_news',
  title: 'Editar una noticia',
  area: 'noticias',
  kind: 'write',
  description:
    'Cambia los campos que le pases de una noticia (por ejemplo published=true para publicar un borrador); el resto queda igual.',
  input: z.object({ id: idArg, ...z.object(newsFields).partial().shape }),
  handler: async ({ id, ...changes }) => {
    const current = await prisma.news.findUnique({
      where: { id },
      select: { title: true, body: true, sourceUrl: true, sourceName: true, published: true },
    });
    if (!current) throw new ToolInputError('Noticia no encontrada');
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    await updateNews(id, { ...current, ...defined });
    return { id, updated: Object.keys(defined) };
  },
});

const deleteNewsTool = defineTool({
  name: 'delete_news',
  title: 'Borrar una noticia',
  area: 'noticias',
  kind: 'write',
  destructive: true,
  description: 'Borra una noticia para siempre. Confirmá con quien lo pidió antes de llamarla.',
  input: z.object({ id: idArg }),
  handler: async ({ id }) => {
    const exists = await prisma.news.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new ToolInputError('Noticia no encontrada');
    await deleteNews(id);
    return { id, deleted: true };
  },
});

export const newsTools = [listNews, createNewsTool, updateNewsTool, deleteNewsTool];
