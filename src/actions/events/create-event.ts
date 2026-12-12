'use server';

import { z } from 'zod';
import prisma from '@/lib/prisma';
import { eventSchema, EventFormData } from '@/schemas/event-schema';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { canCreateEvents } from '@/lib/event-permissions';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getCurrentSession } from '@/actions/auth/get-current-session';

/**
 * Designers of the event's flyer, deduplicated, with only user ids that exist (a stale id is
 * kept as a plain name). None when the event has no flyer left.
 */
const flyerDesignerRows = async (
  designers: { userId?: string | null; name: string }[],
  flyers: string[],
) => {
  const kept = flyers.length > 0 ? designers : [];
  const ids = [...new Set(kept.flatMap((designer) => (designer.userId ? [designer.userId] : [])))];
  const existing = new Set(
    ids.length
      ? (await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true } })).map(
          (user) => user.id,
        )
      : [],
  );
  const seen = new Set<string>();
  return kept.flatMap(({ userId, name }) => {
    const key = userId ?? `name:${name.toLowerCase()}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ name, userId: userId && existing.has(userId) ? userId : null }];
  });
};

/**
 * Creates the event, published or as a draft (only whoever can edit it sees it), and returns it.
 * Nobody is notified: announcing it to the community is a separate step (`announceEvent`). The
 * form calls `createEvent`, which then opens the new event; the MCP server (src/lib/mcp) calls
 * this one directly.
 */
export const createEventRecord = async (data: EventFormData, { draft = false } = {}) => {
  await enforceRateLimit('createContent');

  const validatedData = eventSchema.parse(data);

  const session = await getCurrentSession();

  if (!session) {
    throw new Error('Usuario no autenticado');
  }

  if (!canCreateEvents(session.user)) {
    throw new Error('No tienes permisos para crear eventos');
  }

  // Convertir las fechas de string a Date
  const date = new Date(validatedData.date);
  const endDate = validatedData.endDate ? new Date(validatedData.endDate) : null;

  // Validar que endDate sea posterior a date si está presente
  if (endDate && endDate <= date) {
    throw new Error('La fecha de finalización debe ser posterior a la fecha de inicio');
  }

  const { sponsors, flyerDesigners, ...eventData } = validatedData;
  const designers = await flyerDesignerRows(flyerDesigners, eventData.flyerImages);

  const event = await prisma.event.create({
    data: {
      ...eventData,
      date: date,
      endDate: endDate,
      googleMapsUrl: validatedData.googleMapsUrl ?? null,
      externalRegistrationUrl: validatedData.externalRegistrationUrl ?? null,
      discountCode: validatedData.externalRegistrationUrl
        ? (validatedData.discountCode ?? null)
        : null,
      capacity: validatedData.capacity ?? null,
      createdById: session.user.id,
      publishedAt: draft ? null : new Date(),
      // Quien crea el evento queda como organizador; el resto se suma desde su página.
      organizers: { create: { userId: session.user.id } },
      flyerDesigners: { create: designers },
      sponsors: {
        create:
          sponsors
            ?.filter((s) => s.name.trim() !== '')
            .map((sponsor) => ({
              name: sponsor.name,
              website: sponsor.website && sponsor.website.trim() !== '' ? sponsor.website : null,
              logo: sponsor.logo ?? null,
            })) || [],
      },
    },
  });

  revalidatePath('/eventos');
  return event;
};

/** Creates the event and opens it; a published upcoming one opens offering to announce it. */
export const createEvent = async (data: EventFormData, options: { draft?: boolean } = {}) => {
  const draft = z.boolean().optional().parse(options.draft) ?? false;
  const event = await createEventRecord(data, { draft });
  const offerAnnouncement = !draft && event.date > new Date();
  redirect(`/eventos/${event.id}${offerAnnouncement ? '?anunciar' : ''}`);
};
