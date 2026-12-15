import { z } from 'zod';
import {
  createSocialPost,
  setSocialPostStatus,
  updateSocialPost,
} from '@/actions/social-posts/social-posts';
import prisma from '@/lib/prisma';
import {
  SOCIAL_POST_SELECT,
  socialPostOrder,
  socialPostWhere,
  type SocialPostRow,
} from '@/lib/social-posts';
import { socialChannelKeys, socialStatusKeys } from '@/schemas/social-post-schema';
import { defineTool } from '../define';
import { idArg, listResult, page, pageArgs } from '../pagination';
import { mediaRefArg } from './media';

const PATH = '/admin/redes';

const isoDate = z.iso
  .datetime({ offset: true })
  .describe('Fecha y hora ISO 8601 con zona, por ejemplo 2026-11-20T19:00:00-03:00.');

const channel = z.enum(socialChannelKeys).describe('INSTAGRAM_POST, INSTAGRAM_STORY o LINKEDIN.');

/** What a post takes, as plain JSON. The action's socialPostSchema validates it again. */
const postFields = {
  title: z
    .string()
    .max(120)
    .nullable()
    .optional()
    .describe('Nombre interno para reconocerla en la lista.'),
  text: z
    .string()
    .max(3000)
    .optional()
    .describe('Texto o caption, tal cual sale (Instagram hasta 2200, LinkedIn hasta 3000).'),
  images: z
    .array(mediaRefArg)
    .max(20)
    .optional()
    .describe('Imágenes subidas con upload_file, en el orden del carrusel (Instagram hasta 10).'),
  pdf: mediaRefArg
    .nullable()
    .optional()
    .describe('PDF subido con upload_file, para un carrusel de LinkedIn (sin imágenes).'),
  scheduledFor: isoDate.nullable().optional().describe('Cuándo sale en la red.'),
  publishedUrl: z.string().max(2048).nullable().optional().describe('Link al post ya publicado.'),
  eventId: idArg.nullable().optional().describe('Evento del que habla, si es de uno.'),
};

const summary = (post: SocialPostRow) => ({ ...post, path: `${PATH}#${post.id}` });

const listSocialPosts = defineTool({
  name: 'list_social_posts',
  title: 'Listar publicaciones de redes',
  area: 'redes',
  kind: 'read',
  description:
    'Las publicaciones de redes guardadas en el sitio (Instagram post o story, LinkedIn), con su texto, imágenes en orden, PDF, fecha programada, estado (DRAFT, APPROVED, SCHEDULED, PUBLISHED), link si ya salió y evento relacionado. Primero las que tienen fecha, la más cercana arriba.',
  input: z.object({
    status: z.enum(socialStatusKeys).optional(),
    channel: channel.optional(),
    eventId: idArg.optional(),
    ...page,
  }),
  handler: async ({ status, channel: network, eventId, ...pagination }) => {
    const where = socialPostWhere({ status, channel: network, eventId });
    const [items, total] = await Promise.all([
      prisma.socialPost.findMany({
        where,
        orderBy: socialPostOrder(status),
        select: SOCIAL_POST_SELECT,
        ...pageArgs(pagination),
      }),
      prisma.socialPost.count({ where }),
    ]);
    return listResult(items.map(summary), total, pagination.offset);
  },
});

const createSocialPostTool = defineTool({
  name: 'create_social_post',
  title: 'Guardar una publicación de redes',
  area: 'redes',
  kind: 'write',
  description:
    'Guarda en el sitio, como borrador, una publicación de redes que preparaste, para que el equipo la revise en /admin/redes. No publica nada en las redes. Las imágenes y el PDF se suben antes con upload_file.',
  input: z.object({ channel, ...postFields }),
  handler: async ({ pdf, ...args }) => summary(await createSocialPost({ ...args, pdfUrl: pdf })),
});

const updateSocialPostTool = defineTool({
  name: 'update_social_post',
  title: 'Editar una publicación de redes',
  area: 'redes',
  kind: 'write',
  description:
    'Cambia los campos que le pases de una publicación; el resto queda igual. `images`, si viene, reemplaza la lista entera (y su orden). null borra un campo opcional. No cambia el estado: eso es set_social_post_status.',
  input: z.object({ id: idArg, channel: channel.optional(), ...postFields }),
  handler: async ({ id, pdf, ...changes }) => {
    const { post, updated } = await updateSocialPost(id, {
      ...changes,
      ...(pdf !== undefined && { pdfUrl: pdf }),
    });
    return {
      ...summary(post),
      updated: updated.map((field) => (field === 'pdfUrl' ? 'pdf' : field)),
    };
  },
});

const setSocialPostStatusTool = defineTool({
  name: 'set_social_post_status',
  title: 'Cambiar el estado de una publicación',
  area: 'redes',
  kind: 'write',
  description:
    'Mueve una publicación entre DRAFT (borrador), APPROVED (revisada), SCHEDULED (programada en la red: pide `scheduledFor` si no tenía fecha) y PUBLISHED (ya salió: pasá `publishedUrl` con el link). Aprobar la deja a tu nombre; volver a borrador borra la aprobación. Solo guarda el estado: no publica nada.',
  input: z.object({
    id: idArg,
    status: z.enum(socialStatusKeys),
    scheduledFor: isoDate.optional(),
    publishedUrl: z.string().max(2048).optional(),
  }),
  handler: async ({ id, ...input }) => summary(await setSocialPostStatus(id, input)),
});

export const socialPostTools = [
  listSocialPosts,
  createSocialPostTool,
  updateSocialPostTool,
  setSocialPostStatusTool,
];
