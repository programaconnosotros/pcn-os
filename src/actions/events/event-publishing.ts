'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { notifyEveryone } from '@/actions/notifications/notify-users';
import { emailUsers } from '@/actions/notifications/email-users';
import { EventNoticeEmail } from '@/components/events/event-notice-email';
import { ACTIVE_USER } from '@/lib/active-user';
import { canEditEvent } from '@/lib/event-permissions';
import { formatEventWhen, formatEventWhere } from '@/lib/event-notices';
import { enforceRateLimit } from '@/lib/rate-limit';

const eventId = z.string().min(1).max(40);

/** The event, if the current user can edit it; throws otherwise. */
const editableEvent = async (id: string) => {
  const session = await getCurrentSession();
  if (!session) throw new Error('Usuario no autenticado');

  const event = await prisma.event.findUnique({
    where: { id: eventId.parse(id) },
    select: {
      id: true,
      name: true,
      date: true,
      isOnline: true,
      placeName: true,
      address: true,
      city: true,
      publishedAt: true,
      announcedAt: true,
      createdById: true,
      deletedAt: true,
      organizers: { select: { userId: true } },
    },
  });
  if (!event || event.deletedAt) throw new Error('Evento no encontrado');
  if (!canEditEvent(session.user, event)) {
    throw new Error('No tienes permisos para editar este evento');
  }
  return { event, user: session.user };
};

/** Whether the event can still be announced: published, upcoming and never announced. */
const canBeAnnounced = (event: {
  publishedAt: Date | null;
  announcedAt: Date | null;
  date: Date;
}) => !!event.publishedAt && !event.announcedAt && event.date > new Date();

const revalidateEvent = (id: string) => {
  revalidatePath('/eventos');
  revalidatePath(`/eventos/${id}`);
};

/**
 * Publishes a draft event (everyone sees it) or takes it back to draft (only whoever can edit it
 * does). Publishing never notifies anyone: `canAnnounce` says whether to offer `announceEvent`.
 */
export const setEventDraft = async (id: string, draft: boolean) => {
  await enforceRateLimit('editContent');
  const { event } = await editableEvent(id);
  z.boolean().parse(draft);

  const publishedAt = draft ? null : (event.publishedAt ?? new Date());
  if ((event.publishedAt === null) !== draft) {
    await prisma.event.update({ where: { id: event.id }, data: { publishedAt } });
    revalidateEvent(event.id);
  }

  return {
    id: event.id,
    draft,
    publishedAt,
    announcedAt: event.announcedAt,
    canAnnounce: canBeAnnounced({ ...event, publishedAt }),
  };
};

/**
 * Announces a published, upcoming event to the whole community: a notification (and push) and an
 * email to every member with a verified address. Only once per event: the first call claims it,
 * so two clicks or two tabs can't mail everyone twice.
 */
export const announceEvent = async (id: string) => {
  await enforceRateLimit('eventBroadcast');
  const { event, user } = await editableEvent(id);

  if (!event.publishedAt) throw new Error('Publicá el evento antes de anunciarlo');
  if (event.announcedAt) throw new Error('Este evento ya se anunció a la comunidad');
  if (event.date <= new Date()) throw new Error('Este evento ya pasó: no se puede anunciar');

  const announcedAt = new Date();
  const claimed = await prisma.event.updateMany({
    where: { id: event.id, announcedAt: null, publishedAt: { not: null }, deletedAt: null },
    data: { announcedAt },
  });
  if (claimed.count === 0) throw new Error('Este evento ya se anunció a la comunidad');

  await notifyEveryone(
    {
      type: 'event_created',
      push: true,
      title: 'Nuevo evento',
      message: `Se publicó "${event.name}", el ${event.date.toLocaleDateString('es-AR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'America/Argentina/Buenos_Aires',
      })}.`,
      href: `/eventos/${event.id}`,
      metadata: { eventId: event.id },
    },
    user.id,
  );

  // Y por email a todos los que verificaron su dirección: en una sola tanda, de a lotes.
  try {
    const users = await prisma.user.findMany({
      where: { ...ACTIVE_USER, emailVerified: true, id: { not: user.id } },
      select: { name: true, email: true },
    });
    await emailUsers(users, `Nuevo evento: ${event.name}`, (firstName) =>
      EventNoticeEmail({
        userName: firstName,
        eventName: event.name,
        eventId: event.id,
        path: 'eventos/nuevo',
        title: 'Nuevo evento',
        preview: `Se publicó ${event.name}`,
        command: 'pcn eventos --nuevo',
        intro: 'Se publicó un nuevo evento en la comunidad. Anotate desde su página.',
        rows: [
          { label: 'fecha', value: formatEventWhen(event.date) },
          { label: 'lugar', value: formatEventWhere(event) },
        ],
      }),
    );
  } catch (error) {
    console.error('Error emailing everyone about a new event:', error);
  }

  revalidateEvent(event.id);
  return { id: event.id, announcedAt };
};
