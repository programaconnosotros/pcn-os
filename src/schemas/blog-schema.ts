import { z } from 'zod';

// Validación y helpers compartidos (cliente y servidor) para el blog comunitario de /blog.

export const BLOG_REVIEW_QUEUE_PATH = '/admin/blog';

export const BLOG_STATUS_LABELS = {
  PENDING: 'pendiente',
  APPROVED: 'publicado',
  REJECTED: 'rechazado',
} as const;

export const MAX_BLOG_TAGS = 5;
export const MAX_BLOG_TAG_LENGTH = 24;

const safeHttpsUrl = z
  .string()
  .trim()
  .max(2048, 'La URL es demasiado larga')
  .refine((value) => /^https:\/\/[^\s<>"']+$/i.test(value), {
    message: 'Usá una URL https válida',
  });

/** Normaliza una etiqueta: minúsculas, sin espacios extremos, solo letras/números/guiones. */
export const normalizeBlogTag = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+#.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_BLOG_TAG_LENGTH);

/** Convierte texto separado por comas o espacios en una lista única de hasta MAX_BLOG_TAGS. */
export const parseBlogTags = (input: string | string[]): string[] => {
  const parts = Array.isArray(input) ? input : input.split(/[,\n]+/);
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of parts) {
    const tag = normalizeBlogTag(part);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= MAX_BLOG_TAGS) break;
  }
  return tags;
};

/** Genera un slug URL-safe a partir del título del artículo. */
export const slugifyBlogTitle = (title: string): string => {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/-+$/, '');
  return slug || 'articulo';
};

/** Estima los minutos de lectura a ~200 palabras por minuto (mínimo 1). */
export const estimateReadingMinutes = (markdown: string): number => {
  const plain = markdown
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_>#-]+/g, ' ')
    .trim();
  if (!plain) return 1;
  const words = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

export const blogPostFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'El título necesita al menos 5 caracteres')
    .max(120, 'El título puede tener hasta 120 caracteres'),
  summary: z
    .string()
    .trim()
    .min(20, 'El resumen necesita al menos 20 caracteres')
    .max(280, 'El resumen puede tener hasta 280 caracteres'),
  content: z
    .string()
    .trim()
    .min(100, 'El artículo necesita al menos 100 caracteres')
    .max(50_000, 'El artículo puede tener hasta 50.000 caracteres'),
  tagsInput: z.string().trim().max(200, 'Demasiadas etiquetas').default(''),
  coverImageUrl: z
    .string()
    .trim()
    .max(2048)
    .optional()
    .transform((value) => value || undefined)
    .pipe(safeHttpsUrl.optional()),
});

export type BlogPostFormValues = z.input<typeof blogPostFormSchema>;
export type BlogPostFormData = z.output<typeof blogPostFormSchema>;

export const blogPostInputSchema = z.object({
  title: blogPostFormSchema.shape.title,
  summary: blogPostFormSchema.shape.summary,
  content: blogPostFormSchema.shape.content,
  tags: z
    .array(z.string())
    .max(MAX_BLOG_TAGS * 2)
    .default([])
    .transform((items) => parseBlogTags(items)),
  coverImageUrl: z
    .string()
    .trim()
    .max(2048)
    .nullish()
    .transform((value) => value || null)
    .pipe(safeHttpsUrl.nullable()),
});

export type BlogPostInput = z.input<typeof blogPostInputSchema>;
export type BlogPostParsed = z.output<typeof blogPostInputSchema>;

export const blogReviewNoteSchema = z
  .string()
  .trim()
  .max(500, 'La nota puede tener hasta 500 caracteres')
  .nullish()
  .transform((value) => value || null);

export const blogSocialChannelSchema = z.enum(['LINKEDIN', 'INSTAGRAM_POST'], {
  message: 'Elegí LinkedIn o Instagram post',
});

export type BlogSocialChannel = z.infer<typeof blogSocialChannelSchema>;

/** Arma el borrador de texto para redes cuando un admin difunde un artículo publicado. */
export const buildSocialDraftFromBlog = (post: {
  title: string;
  summary: string;
  slug: string;
  authorName: string;
  tags: string[];
  siteUrl: string;
  channel: BlogSocialChannel;
}) => {
  const url = `${post.siteUrl.replace(/\/+$/, '')}/blog/${post.slug}`;
  const hashtags = post.tags
    .slice(0, 4)
    .map((tag) => `#${tag.replace(/[^a-z0-9]/gi, '')}`)
    .filter((tag) => tag.length > 1)
    .join(' ');
  const header = `Nuevo artículo en el blog de programaConNosotros:\n\n"${post.title}"`;
  const byline = `Por ${post.authorName}`;
  const footer =
    post.channel === 'LINKEDIN'
      ? `Leelo completo acá: ${url}`
      : `Leelo completo en el link de la bio (${url})`;
  const parts = [header, post.summary, byline, footer, hashtags].filter(Boolean);
  const limit = post.channel === 'LINKEDIN' ? 3000 : 2200;
  return parts.join('\n\n').slice(0, limit);
};
