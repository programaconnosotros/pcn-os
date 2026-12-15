import { z } from 'zod';
import { closeJobOffer, importJobOffer } from '@/actions/job-offers/job-offers';
import {
  IMPORT_MODALITIES,
  JOB_SENIORITIES,
  JOB_TYPES,
  LATAM_FRIENDLY,
  optionKeys,
} from '@/schemas/job-offer-schema';
import { defineTool } from '../define';
import { ToolInputError } from '../output';
import { idArg } from '../pagination';

const url = z
  .string()
  .max(2048)
  .describe('Link oficial a la publicación (https). Identifica la oferta: no se repite.');

const createJobOfferTool = defineTool({
  name: 'create_job_offer',
  title: 'Publicar una oferta importada',
  area: 'empleos',
  kind: 'write',
  description:
    'Publica en /empleos una posición encontrada en otra bolsa (Ramp, Buffer, Silver.dev...), marcada como importada y con su fuente y el link a la publicación original. Si ya hay una oferta con esa url devuelve la existente (created=false) sin duplicarla ni cambiarla. No avisa a nadie. El summary es un resumen propio y corto, nunca el texto de la oferta copiado.',
  input: z.object({
    title: z.string().min(3).max(100),
    company: z.string().min(2).max(100),
    sourceName: z
      .string()
      .min(2)
      .max(100)
      .describe('De dónde salió: "Ramp", "Silver.dev", "Bowery"...'),
    url,
    modality: z.enum(optionKeys(IMPORT_MODALITIES)),
    location: z.string().min(2).max(100).describe('Ciudad o región, o "Remoto".'),
    latamFriendly: z
      .enum(optionKeys(LATAM_FRIENDLY))
      .default('unknown')
      .describe('Si toma gente desde Latinoamérica.'),
    type: z.enum(optionKeys(JOB_TYPES)).default('full-time').describe('Jornada.'),
    seniority: z.enum(optionKeys(JOB_SENIORITIES)).nullable().optional(),
    salaryMin: z.number().int().min(0).nullable().optional().describe('Anual, en currency.'),
    salaryMax: z.number().int().min(0).nullable().optional().describe('Anual, en currency.'),
    currency: z
      .string()
      .max(3)
      .nullable()
      .optional()
      .describe('Código ISO de 3 letras (USD, ARS). Obligatorio si hay salario.'),
    tags: z
      .array(z.string().min(1).max(30))
      .max(8)
      .default([])
      .describe('Área y tecnologías: "backend", "full-stack", "TypeScript"...'),
    summary: z
      .string()
      .min(20)
      .max(500)
      .describe('Resumen propio de 500 caracteres o menos: qué hace el puesto y qué piden.'),
  }),
  handler: async (args) => {
    const { offer, created } = await importJobOffer(args);
    return { ...offer, created, path: '/empleos' };
  },
});

const closeJobOfferTool = defineTool({
  name: 'close_job_offer',
  title: 'Cerrar una oferta de empleo',
  area: 'empleos',
  kind: 'write',
  description:
    'Cierra una oferta de /empleos, por id o por la url de su publicación original: sale de la lista pero no se borra, y queda la fecha de cierre (closedAt). Cerrar una ya cerrada no cambia nada.',
  input: z.object({ id: idArg.optional(), url: url.optional() }),
  handler: async ({ id, url: sourceUrl }) => {
    if (!id === !sourceUrl) throw new ToolInputError('Pasá el id o la url, uno de los dos');
    const { offer, alreadyClosed } = await closeJobOffer({ id, url: sourceUrl });
    return { ...offer, alreadyClosed };
  },
});

export const jobOfferTools = [createJobOfferTool, closeJobOfferTool];
