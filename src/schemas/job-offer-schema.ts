import { z } from 'zod';

// Una oferta de /empleos: qué puesto, en qué empresa, cómo se trabaja y dónde postularse.

export const JOB_TYPES = {
  'full-time': 'full-time',
  'part-time': 'part-time',
  freelance: 'freelance',
  pasantia: 'pasantía',
} as const;

export const JOB_MODALITIES = {
  remoto: 'remoto',
  hibrido: 'híbrido',
  presencial: 'presencial',
} as const;

export const JOB_SENIORITIES = {
  trainee: 'trainee',
  junior: 'junior',
  'semi-senior': 'semi senior',
  senior: 'senior',
  lead: 'lead',
} as const;

/** The ids of an options record, as the tuple `z.enum` takes. */
export const optionKeys = <T extends Record<string, string>>(record: T) =>
  Object.keys(record) as [keyof T & string, ...(keyof T & string)[]];

const isEmail = (value: string) => z.string().email().safeParse(value).success;

export const jobOfferSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { message: 'Poné el puesto' })
    .max(100, { message: 'Máximo 100 caracteres' }),
  company: z
    .string()
    .trim()
    .min(2, { message: 'Poné la empresa' })
    .max(100, { message: 'Máximo 100 caracteres' }),
  location: z
    .string()
    .trim()
    .min(2, { message: 'Poné dónde es (o "Remoto")' })
    .max(100, { message: 'Máximo 100 caracteres' }),
  type: z.enum(optionKeys(JOB_TYPES), { message: 'Elegí la jornada' }),
  modality: z.enum(optionKeys(JOB_MODALITIES), { message: 'Elegí la modalidad' }),
  seniority: z
    .enum(optionKeys(JOB_SENIORITIES))
    .nullish()
    .transform((value) => value ?? null),
  description: z
    .string()
    .trim()
    .min(20, { message: 'Contá un poco más del puesto (20 caracteres o más)' })
    .max(3000, { message: 'Máximo 3000 caracteres' }),
  tags: z
    .array(z.string().trim().min(1).max(30))
    .max(8, { message: 'Hasta 8 tecnologías' })
    .transform((tags) => [...new Set(tags)]),
  applyUrl: z
    .string()
    .trim()
    .max(500, { message: 'Máximo 500 caracteres' })
    .refine((value) => value.startsWith('https://') || isEmail(value), {
      message: 'Poné un link https o un email para postularse',
    }),
});

export type JobOfferInput = z.input<typeof jobOfferSchema>;
export type JobOfferData = z.output<typeof jobOfferSchema>;

/** Where the "postularme" button goes: the link itself or a mail to the address. */
export const applyHref = (applyUrl: string) =>
  applyUrl.startsWith('https://') ? applyUrl : `mailto:${applyUrl}`;

// Ofertas que el asistente trae de otras bolsas (Ramp, Silver.dev...) por el MCP: un resumen corto
// y el link a la publicación oficial, que no se repite.

export const LATAM_FRIENDLY = { yes: 'sí', no: 'no', unknown: 'sin confirmar' } as const;

/** The board's modalities in the English the importer speaks. */
export const IMPORT_MODALITIES = {
  remote: 'remoto',
  hybrid: 'hibrido',
  onsite: 'presencial',
} as const satisfies Record<string, keyof typeof JOB_MODALITIES>;

/** The link without its #fragment, so the same posting always dedupes to the same row. */
export const normalizeSourceUrl = (url: string) => url.trim().split('#')[0]!;

export const sourceUrlSchema = z
  .string()
  .trim()
  .max(2048, { message: 'Máximo 2048 caracteres' })
  .refine((value) => value.startsWith('https://') && z.string().url().safeParse(value).success, {
    message: 'El link a la publicación tiene que ser https',
  })
  .transform(normalizeSourceUrl);

export const importedJobOfferSchema = z
  .object({
    title: jobOfferSchema.shape.title,
    company: jobOfferSchema.shape.company,
    sourceName: z.string().trim().min(2).max(100),
    url: sourceUrlSchema,
    modality: z.enum(optionKeys(IMPORT_MODALITIES)).transform((value) => IMPORT_MODALITIES[value]),
    location: jobOfferSchema.shape.location,
    type: jobOfferSchema.shape.type.default('full-time'),
    latamFriendly: z.enum(optionKeys(LATAM_FRIENDLY)).default('unknown'),
    seniority: jobOfferSchema.shape.seniority,
    salaryMin: z.number().int().min(0).max(10_000_000).nullish(),
    salaryMax: z.number().int().min(0).max(10_000_000).nullish(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, { message: 'La moneda va como código de 3 letras (USD, ARS)' })
      .transform((value) => value.toUpperCase())
      .nullish(),
    tags: jobOfferSchema.shape.tags.default([]),
    summary: z
      .string()
      .trim()
      .min(20, { message: 'El resumen necesita 20 caracteres o más' })
      .max(500, { message: 'El resumen va en 500 caracteres o menos' }),
  })
  .refine(
    ({ salaryMin, salaryMax }) => salaryMin == null || salaryMax == null || salaryMin <= salaryMax,
    { message: 'salaryMin no puede ser mayor que salaryMax', path: ['salaryMax'] },
  )
  .refine(({ salaryMin, salaryMax, currency }) => (salaryMin ?? salaryMax) == null || !!currency, {
    message: 'Con un salario va la moneda',
    path: ['currency'],
  });

export type ImportedJobOfferInput = z.input<typeof importedJobOfferSchema>;
