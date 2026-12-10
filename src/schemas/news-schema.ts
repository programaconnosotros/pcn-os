import { z } from 'zod';

// Una noticia de /feed: título, cuerpo en markdown (listas, links, negritas, código; sin imágenes)
// y, si viene de otro lado, la fuente.

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Máximo ${max} caracteres` })
    .nullish()
    .transform((value) => value || null);

export const newsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { message: 'El título debe tener al menos 3 caracteres' })
    .max(200, { message: 'El título no puede exceder 200 caracteres' }),
  body: z
    .string()
    .trim()
    .min(10, { message: 'El cuerpo debe tener al menos 10 caracteres' })
    .max(10000, { message: 'El cuerpo no puede exceder 10000 caracteres' }),
  sourceUrl: optionalText(2048).refine((url) => url === null || /^https?:\/\//i.test(url), {
    message: 'La fuente tiene que ser una URL http(s)',
  }),
  sourceName: optionalText(100),
  published: z.boolean().default(true),
});

export type NewsInput = z.input<typeof newsSchema>;
