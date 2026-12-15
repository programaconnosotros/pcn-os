import { z } from 'zod';
import prisma from '@/lib/prisma';
import { createEventRecord } from '@/actions/events/create-event';
import { updateEventRecord } from '@/actions/events/update-event';
import {
  announceEvent as announceEventAction,
  setEventDraft,
} from '@/actions/events/event-publishing';
import { resolveMediaRef, resolveMediaRefs } from '@/lib/media-files';
import type { EventFormData } from '@/schemas/event-schema';
import { UNTRUSTED_NOTE, defineTool } from '../define';
import { ToolInputError } from '../output';
import { idArg, listResult, page, pageArgs, searchText } from '../pagination';
import { CONTACT_SELECT, PERSON_SELECT } from '../selects';

const EVENT_LIST_SELECT = {
  id: true,
  name: true,
  date: true,
  endDate: true,
  isOnline: true,
  city: true,
  placeName: true,
  address: true,
  capacity: true,
  markedAsFull: true,
  callForSpeakersEnabled: true,
  externalRegistrationUrl: true,
  shortcut: true,
  publishedAt: true,
  announcedAt: true,
  deletedAt: true,
  _count: {
    select: {
      registrations: { where: { cancelledAt: null } },
      waitlistEntries: { where: { cancelledAt: null, promotedAt: null } },
      talks: true,
    },
  },
} as const;

const isoDate = z.iso
  .datetime({ offset: true })
  .describe('Fecha y hora ISO 8601 con zona, por ejemplo 2026-11-20T19:00:00-03:00.');

/** What an event takes, as plain JSON. The site's own eventSchema validates it again. */
const eventFields = {
  name: z.string().min(3).max(200),
  description: z.string().min(10).max(2000),
  date: isoDate,
  endDate: isoDate.optional(),
  isOnline: z.boolean().optional().describe('true si es virtual (no pide ciudad ni dirección).'),
  city: z.string().max(100).optional(),
  placeName: z.string().max(100).optional(),
  address: z.string().max(200).optional(),
  googleMapsUrl: z.string().max(500).optional(),
  capacity: z.number().int().min(1).max(100_000).optional().describe('Cupo; sin cupo si falta.'),
  externalRegistrationUrl: z.url().max(500).optional(),
  streamingUrl: z.url().max(500).optional(),
  markedAsFull: z.boolean().optional(),
  callForSpeakersEnabled: z.boolean().optional().describe('Si se pueden proponer charlas.'),
  shortcut: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(60)
    .optional()
    .describe('Atajo de URL (programaconnosotros.com/<atajo>).'),
  sponsors: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        website: z.url().max(500).optional(),
        logo: z
          .string()
          .max(2048)
          .optional()
          .describe('URL https del logo, o el id de una imagen subida con upload_file.'),
      }),
    )
    .max(30)
    .optional(),
  flyerImages: z
    .array(z.string().min(1).max(2048))
    .max(10)
    .optional()
    .describe(
      'Flyers del evento, en orden: ids o urls de imágenes subidas con upload_file (las que ya tenía el evento, tal cual las devuelve get_event, también valen). Si viene, reemplaza la lista entera.',
    ),
};

type MediaFields = { flyerImages?: string[]; sponsors?: EventFormData['sponsors'] };

/**
 * Flyers and sponsor logos as public URLs of the site's storage: an upload's id becomes its URL,
 * and every flyer has to exist there (or be a path of the site, like the older events' flyers).
 */
const resolveEventMedia = async <T extends MediaFields>(fields: T): Promise<T> => ({
  ...fields,
  ...(fields.flyerImages && {
    flyerImages: await resolveMediaRefs(fields.flyerImages, 'image', { allowSitePaths: true }),
  }),
  ...(fields.sponsors && {
    sponsors: await Promise.all(
      fields.sponsors.map(async (sponsor) => ({
        ...sponsor,
        logo:
          sponsor.logo && !/^(https:\/\/|\/)/.test(sponsor.logo)
            ? await resolveMediaRef(sponsor.logo, 'image')
            : sponsor.logo,
      })),
    ),
  }),
});

const listEvents = defineTool({
  name: 'list_events',
  title: 'Listar eventos',
  area: 'eventos',
  kind: 'read',
  description:
    'Eventos de la comunidad con su fecha, lugar, cupo e inscriptos activos, si es borrador (`draft`) y cuándo se anunció a la comunidad (`announcedAt`). Por defecto los próximos primero; `when` elige próximos, pasados o todos.',
  input: z.object({
    when: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
    drafts: z
      .enum(['include', 'only', 'exclude'])
      .default('include')
      .describe('Borradores: incluirlos (por defecto), solo ellos o ninguno.'),
    search: searchText.optional().describe('Parte del nombre del evento.'),
    includeDeleted: z.boolean().default(false).describe('Incluir los eventos borrados.'),
    ...page,
  }),
  handler: async ({ when, drafts, search, includeDeleted, ...pagination }) => {
    const now = new Date();
    const where = {
      ...(includeDeleted ? {} : { deletedAt: null }),
      ...(drafts === 'only' && { publishedAt: null }),
      ...(drafts === 'exclude' && { publishedAt: { not: null } }),
      ...(when === 'upcoming' && { date: { gte: now } }),
      ...(when === 'past' && { date: { lt: now } }),
      ...(search && { name: { contains: search, mode: 'insensitive' as const } }),
    };
    const [items, total] = await Promise.all([
      prisma.event.findMany({
        where,
        select: EVENT_LIST_SELECT,
        orderBy: { date: when === 'upcoming' ? 'asc' : 'desc' },
        ...pageArgs(pagination),
      }),
      prisma.event.count({ where }),
    ]);
    return listResult(
      items.map(({ _count, ...event }) => ({
        ...event,
        draft: event.publishedAt === null,
        path: `/eventos/${event.id}`,
        registrations: _count.registrations,
        waitlist: _count.waitlistEntries,
        talks: _count.talks,
      })),
      total,
      pagination.offset,
    );
  },
});

const getEvent = defineTool({
  name: 'get_event',
  title: 'Ver un evento',
  area: 'eventos',
  kind: 'read',
  description: `Todo sobre un evento: descripción, lugar, organizadores, sponsors, charlas, anuncios y cuántos se anotaron. ${UNTRUSTED_NOTE}`,
  input: z.object({ id: idArg }),
  handler: async ({ id }) => {
    const event = await prisma.event.findUnique({
      where: { id },
      select: {
        ...EVENT_LIST_SELECT,
        description: true,
        googleMapsUrl: true,
        streamingUrl: true,
        flyerImages: true,
        createdAt: true,
        updatedAt: true,
        createdBy: { select: PERSON_SELECT },
        organizers: { select: { user: { select: PERSON_SELECT } } },
        sponsors: { select: { name: true, website: true, logo: true } },
        flyerDesigners: { select: { name: true, userId: true } },
        talks: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            title: true,
            videoUrl: true,
            slidesUrl: true,
            speakers: { select: { speakerName: true, userId: true } },
          },
        },
        announcements: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, title: true, published: true, createdAt: true },
        },
      },
    });
    if (!event) throw new ToolInputError('Evento no encontrado');
    const { _count, organizers, ...rest } = event;
    return {
      ...rest,
      draft: event.publishedAt === null,
      path: `/eventos/${event.id}`,
      organizers: organizers.map((organizer) => organizer.user),
      registrations: _count.registrations,
      waitlist: _count.waitlistEntries,
    };
  },
});

const getEventRegistrations = defineTool({
  name: 'get_event_registrations',
  title: 'Inscriptos de un evento',
  area: 'eventos',
  kind: 'read',
  sensitive: true,
  description:
    'Quiénes se anotaron a un evento y quiénes esperan lugar, con email y teléfono. Datos privados: usalos solo para lo que se pidió.',
  input: z.object({
    eventId: idArg,
    includeCancelled: z.boolean().default(false),
  }),
  handler: async ({ eventId, includeCancelled }) => {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, name: true, date: true, capacity: true },
    });
    if (!event) throw new ToolInputError('Evento no encontrado');
    const active = includeCancelled ? {} : { cancelledAt: null };
    const [registrations, waitlist] = await Promise.all([
      prisma.eventRegistration.findMany({
        where: { eventId, ...active },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, cancelledAt: true, user: { select: CONTACT_SELECT } },
      }),
      prisma.eventWaitlistEntry.findMany({
        where: { eventId, ...active, ...(includeCancelled ? {} : { promotedAt: null }) },
        orderBy: { createdAt: 'asc' },
        select: {
          createdAt: true,
          cancelledAt: true,
          promotedAt: true,
          user: { select: CONTACT_SELECT },
        },
      }),
    ]);
    return { event, registrations, waitlist };
  },
});

const createEvent = defineTool({
  name: 'create_event',
  title: 'Crear un evento',
  area: 'eventos',
  kind: 'write',
  description:
    'Crea un evento, con vos como organizador. Con `draft: true` queda como borrador: solo lo ven quienes pueden editarlo, hasta publicarlo con set_event_draft. No avisa a nadie: el anuncio a la comunidad es announce_event, aparte. Un evento presencial necesita ciudad, lugar y dirección. Los flyers (`flyerImages`) se suben antes con upload_file.',
  input: z.object({
    ...eventFields,
    draft: z.boolean().default(false).describe('true para crearlo como borrador, sin publicar.'),
  }),
  handler: async ({ draft, ...args }) => {
    const event = await createEventRecord((await resolveEventMedia(args)) satisfies EventFormData, {
      draft,
    });
    return {
      id: event.id,
      name: event.name,
      path: `/eventos/${event.id}`,
      draft,
      ...(!draft &&
        event.date > new Date() && {
          next: 'Publicado y sin anunciar. Preguntá si quiere anunciarlo a la comunidad (announce_event).',
        }),
    };
  },
});

// The fields whose change `updateEventRecord` tells the people signed up about.
const WHEN_OR_WHERE = ['date', 'endDate', 'isOnline', 'city', 'placeName', 'address'] as const;

/**
 * Whether an edit can reach anyone: it touches the date or place of an event that is still to
 * come and has people signed up. Editing a draft (no registrations) or its text never spends the
 * mcpNotify budget.
 */
const editNotifies = async (args: Record<string, unknown>) => {
  if (typeof args.id !== 'string' || !WHEN_OR_WHERE.some((field) => field in args)) return false;
  const event = await prisma.event.findUnique({
    where: { id: args.id },
    select: { date: true, _count: { select: { registrations: { where: { cancelledAt: null } } } } },
  });
  if (!event || event._count.registrations === 0) return false;
  const date = typeof args.date === 'string' ? new Date(args.date) : event.date;
  return !(date <= new Date());
};

const updateEvent = defineTool({
  name: 'update_event',
  title: 'Editar un evento',
  area: 'eventos',
  kind: 'write',
  notifies: editNotifies,
  description:
    'Cambia los campos que le pases de un evento; el resto queda igual. Si cambia la fecha o el lugar de un evento futuro, les avisa a los inscriptos. `sponsors` y `flyerImages`, si vienen, reemplazan la lista entera.',
  input: z.object({ id: idArg, ...z.object(eventFields).partial().shape }),
  handler: async ({ id, ...changes }) => {
    const event = await prisma.event.findUnique({
      where: { id },
      select: {
        name: true,
        description: true,
        date: true,
        endDate: true,
        isOnline: true,
        city: true,
        placeName: true,
        address: true,
        googleMapsUrl: true,
        capacity: true,
        externalRegistrationUrl: true,
        streamingUrl: true,
        markedAsFull: true,
        callForSpeakersEnabled: true,
        shortcut: true,
        flyerImages: true,
        deletedAt: true,
        sponsors: { select: { name: true, website: true, logo: true } },
        flyerDesigners: { select: { name: true, userId: true } },
      },
    });
    if (!event || event.deletedAt) throw new ToolInputError('Evento no encontrado');

    const current: EventFormData = {
      name: event.name,
      description: event.description,
      date: event.date.toISOString(),
      endDate: event.endDate?.toISOString(),
      isOnline: event.isOnline,
      city: event.city ?? undefined,
      placeName: event.placeName ?? undefined,
      address: event.address ?? undefined,
      googleMapsUrl: event.googleMapsUrl ?? undefined,
      capacity: event.capacity ?? undefined,
      externalRegistrationUrl: event.externalRegistrationUrl ?? undefined,
      streamingUrl: event.streamingUrl ?? undefined,
      markedAsFull: event.markedAsFull,
      callForSpeakersEnabled: event.callForSpeakersEnabled,
      shortcut: event.shortcut ?? undefined,
      flyerImages: event.flyerImages,
      flyerDesigners: event.flyerDesigners,
      sponsors: event.sponsors.map((sponsor) => ({
        name: sponsor.name,
        website: sponsor.website ?? undefined,
        logo: sponsor.logo ?? undefined,
      })),
    };
    const defined = await resolveEventMedia(
      Object.fromEntries(
        Object.entries(changes).filter(([, value]) => value !== undefined),
      ) as typeof changes,
    );
    await updateEventRecord(id, { ...current, ...defined });
    return { id, path: `/eventos/${id}`, updated: Object.keys(defined) };
  },
});

const setDraft = defineTool({
  name: 'set_event_draft',
  title: 'Publicar o volver a borrador',
  area: 'eventos',
  kind: 'write',
  description:
    'Publica un evento borrador (`draft: false`: aparece en /eventos, el feed y el buscador, y acepta inscripciones) o lo vuelve a borrador (`draft: true`: solo lo ven quienes pueden editarlo). No avisa a nadie. Si `canAnnounce` vuelve true, el evento todavía no se anunció: recomendá anunciarlo y preguntá antes de llamar a announce_event.',
  input: z.object({ id: idArg, draft: z.boolean() }),
  handler: async ({ id, draft }) => {
    const result = await setEventDraft(id, draft);
    return { ...result, path: `/eventos/${id}` };
  },
});

const announceEvent = defineTool({
  name: 'announce_event',
  title: 'Anunciar un evento',
  area: 'eventos',
  kind: 'write',
  notifies: true,
  description:
    'Anuncia un evento publicado y futuro a TODA LA COMUNIDAD: notificación en la app y email a cada miembro. Se manda una sola vez por evento. Confirmá con quien lo pidió antes de llamarla.',
  input: z.object({ id: idArg }),
  handler: async ({ id }) => {
    const result = await announceEventAction(id);
    return { ...result, path: `/eventos/${id}` };
  },
});

export const eventTools = [
  listEvents,
  getEvent,
  getEventRegistrations,
  createEvent,
  updateEvent,
  setDraft,
  announceEvent,
];
