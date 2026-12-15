import { z } from 'zod';

// Una publicación de redes que prepara el equipo: en qué red sale, el texto, las piezas (imágenes
// en orden o el PDF de LinkedIn), cuándo sale y en qué quedó.

export const SOCIAL_CHANNELS = {
  INSTAGRAM_POST: 'instagram post',
  INSTAGRAM_STORY: 'instagram story',
  LINKEDIN: 'linkedin',
} as const;

export const SOCIAL_STATUSES = {
  DRAFT: 'borrador',
  APPROVED: 'aprobado',
  SCHEDULED: 'programado',
  PUBLISHED: 'publicado',
} as const;

export type SocialChannel = keyof typeof SOCIAL_CHANNELS;
export type SocialStatus = keyof typeof SOCIAL_STATUSES;

export const socialChannelKeys = Object.keys(SOCIAL_CHANNELS) as [
  SocialChannel,
  ...SocialChannel[],
];
export const socialStatusKeys = Object.keys(SOCIAL_STATUSES) as [SocialStatus, ...SocialStatus[]];

/** Lo que acepta cada red: largo del texto e imágenes por publicación. */
export const CHANNEL_LIMITS: Record<SocialChannel, { text: number; images: number }> = {
  INSTAGRAM_POST: { text: 2200, images: 10 },
  INSTAGRAM_STORY: { text: 2200, images: 10 },
  LINKEDIN: { text: 3000, images: 20 },
};

const isoDate = z.iso.datetime({ offset: true, message: 'Fecha ISO 8601 con zona' });

const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => /^https:\/\/\S+$/.test(value), { message: 'Poné un link https' });

/** Una publicación completa, ya con las piezas resueltas a URLs del sitio. */
export const socialPostSchema = z
  .object({
    channel: z.enum(socialChannelKeys, { message: 'Elegí la red' }),
    title: z
      .string()
      .trim()
      .max(120, { message: 'Máximo 120 caracteres' })
      .nullish()
      .transform((value) => value || null),
    text: z.string().max(3000, { message: 'Máximo 3000 caracteres' }).default(''),
    images: z.array(z.string().max(2048)).max(20).default([]),
    pdfUrl: z
      .string()
      .max(2048)
      .nullish()
      .transform((value) => value || null),
    scheduledFor: isoDate.nullish().transform((value) => (value ? new Date(value) : null)),
    publishedUrl: httpsUrl.nullish().transform((value) => value || null),
    eventId: z
      .string()
      .max(64)
      .nullish()
      .transform((value) => value || null),
  })
  .superRefine((post, ctx) => {
    const limits = CHANNEL_LIMITS[post.channel];
    const name = SOCIAL_CHANNELS[post.channel];
    if (post.text.length > limits.text) {
      ctx.addIssue({
        code: 'custom',
        path: ['text'],
        message: `En ${name} el texto llega hasta ${limits.text} caracteres`,
      });
    }
    if (post.images.length > limits.images) {
      ctx.addIssue({
        code: 'custom',
        path: ['images'],
        message: `En ${name} van hasta ${limits.images} imágenes`,
      });
    }
    if (post.pdfUrl && post.channel !== 'LINKEDIN') {
      ctx.addIssue({ code: 'custom', path: ['pdfUrl'], message: 'El PDF es solo para LinkedIn' });
    }
    if (post.pdfUrl && post.images.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['pdfUrl'],
        message: 'Un post de LinkedIn lleva imágenes o un PDF, no las dos cosas',
      });
    }
  });

export type SocialPostInput = z.input<typeof socialPostSchema>;
export type SocialPostData = z.output<typeof socialPostSchema>;

/** Cambio de estado, con lo que pide cada uno: la fecha al programar y el link al publicar. */
export const socialStatusSchema = z.object({
  status: z.enum(socialStatusKeys, { message: 'Estado inválido' }),
  scheduledFor: isoDate.optional(),
  publishedUrl: httpsUrl.optional(),
});

export type SocialStatusInput = z.input<typeof socialStatusSchema>;
