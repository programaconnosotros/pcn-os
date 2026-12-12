'use client';

import { createEvent } from '@/actions/events/create-event';
import { EventForm } from '@/components/events/event-form';
import { EventFormData } from '@/schemas/event-schema';
import { isRedirectError } from '@/lib/error-handler';
import { toast } from 'sonner';
import { actionErrorMessage } from '@/lib/rate-limit-messages';

export function NewEventForm({ flyerAgent = false }: { flyerAgent?: boolean }) {
  const onSubmit = async (values: EventFormData, { draft }: { draft: boolean }) => {
    const toastId = toast.loading(draft ? 'Guardando borrador...' : 'Creando evento...');

    try {
      await createEvent(values, { draft });
    } catch (error) {
      if (isRedirectError(error)) {
        toast.success(draft ? 'Borrador guardado' : 'Evento creado exitosamente! 🎉', {
          id: toastId,
        });
        throw error;
      }

      console.error('Error al crear el evento', error);
      toast.error(actionErrorMessage(error, 'Ocurrió un error al crear el evento', true), {
        id: toastId,
      });
    }
  };

  return (
    <EventForm
      onSubmit={onSubmit}
      submitLabel="crearEvento();"
      cancelHref="/eventos"
      flyerAgent={flyerAgent}
      draftOption
    />
  );
}
