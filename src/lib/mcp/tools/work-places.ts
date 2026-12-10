import { z } from 'zod';
import prisma from '@/lib/prisma';
import {
  createWorkPlace,
  deleteWorkPlace,
  updateWorkPlace,
} from '@/actions/work-places/work-places';
import { defineTool } from '../define';
import { ToolInputError } from '../output';
import { idArg } from '../pagination';

const rating = (what: string) => z.number().int().min(1).max(5).describe(`${what}, de 1 a 5.`);

// The photo is left out: it has to be uploaded to the site's bucket from /lugares.
const workPlaceFields = {
  name: z.string().min(2).max(100),
  city: z.string().min(2).max(100),
  address: z.string().max(200).nullable().optional(),
  googleMapsUrl: z
    .string()
    .max(500)
    .nullable()
    .optional()
    .describe('Link de Google Maps del lugar (maps.app.goo.gl o google.com/maps).'),
  wifi: rating('Qué tan bueno es el wifi'),
  plugs: rating('Cuántas mesas tienen enchufe'),
  calls: rating('Qué tan silencioso es para tener llamadas (5 = ideal)'),
  foodQuality: rating('Calidad de la comida')
    .nullable()
    .optional()
    .describe('null si no hay comida.'),
  foodVariety: rating('Variedad de la comida')
    .nullable()
    .optional()
    .describe('null si no hay comida.'),
  notes: z.string().max(1000).nullable().optional().describe('Comentarios libres sobre el lugar.'),
};

const createWorkPlaceTool = defineTool({
  name: 'create_work_place',
  title: 'Agregar un lugar para trabajar',
  area: 'lugares',
  kind: 'write',
  description:
    'Suma un café o lugar para trabajar a /lugares, a nombre del admin que usa el token, con sus puntajes de 1 a 5. La foto se sube desde la web.',
  input: z.object(workPlaceFields),
  handler: async (args) => {
    const { id } = await createWorkPlace({
      ...args,
      foodQuality: args.foodQuality ?? null,
      foodVariety: args.foodVariety ?? null,
    });
    return { id, path: '/lugares' };
  },
});

const updateWorkPlaceTool = defineTool({
  name: 'update_work_place',
  title: 'Editar un lugar para trabajar',
  area: 'lugares',
  kind: 'write',
  description:
    'Cambia los campos que le pases de un lugar de /lugares; el resto (y la foto) queda igual.',
  input: z.object({ id: idArg, ...z.object(workPlaceFields).partial().shape }),
  handler: async ({ id, ...changes }) => {
    const current = await prisma.workPlace.findUnique({
      where: { id },
      select: {
        name: true,
        city: true,
        address: true,
        googleMapsUrl: true,
        wifi: true,
        plugs: true,
        calls: true,
        foodQuality: true,
        foodVariety: true,
        notes: true,
        photoUrl: true,
      },
    });
    if (!current) throw new ToolInputError('Lugar no encontrado');
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    await updateWorkPlace(id, { ...current, ...defined });
    return { id, updated: Object.keys(defined) };
  },
});

const deleteWorkPlaceTool = defineTool({
  name: 'delete_work_place',
  title: 'Borrar un lugar para trabajar',
  area: 'lugares',
  kind: 'write',
  destructive: true,
  description:
    'Borra un lugar de /lugares para siempre. Confirmá con quien lo pidió antes de llamarla.',
  input: z.object({ id: idArg }),
  handler: async ({ id }) => {
    const exists = await prisma.workPlace.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new ToolInputError('Lugar no encontrado');
    await deleteWorkPlace(id);
    return { id, deleted: true };
  },
});

export const workPlaceTools = [createWorkPlaceTool, updateWorkPlaceTool, deleteWorkPlaceTool];
