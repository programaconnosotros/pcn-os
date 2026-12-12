'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, EyeOff, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { announceEvent, setEventDraft } from '@/actions/events/event-publishing';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { LocalDate } from '@/components/ui/local-date-time';
import { actionErrorMessage } from '@/lib/rate-limit-messages';
import { cn } from '@/lib/utils';

/**
 * Whoever can edit the event publishes it, takes it back to draft and announces it to the whole
 * community, which never happens on its own: publishing an upcoming event that wasn't announced
 * yet asks whether to announce it now. `offerAnnouncement` asks the same right away (a newly
 * created event opens with `?anunciar`).
 */
export function EventPublishing({
  eventId,
  eventName,
  isDraft,
  announcedAt,
  isUpcoming,
  offerAnnouncement = false,
}: {
  eventId: string;
  eventName: string;
  isDraft: boolean;
  announcedAt: Date | null;
  isUpcoming: boolean;
  offerAnnouncement?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const canAnnounce = !isDraft && !announcedAt && isUpcoming;
  const [announcing, setAnnouncing] = useState(offerAnnouncement && canAnnounce);

  // The offer opens once: a reload shouldn't ask again.
  useEffect(() => {
    if (offerAnnouncement) router.replace(pathname, { scroll: false });
  }, [offerAnnouncement, pathname, router]);

  const setDraft = (draft: boolean) =>
    startTransition(async () => {
      try {
        const result = await setEventDraft(eventId, draft);
        toast.success(draft ? 'El evento volvió a borrador' : 'Evento publicado');
        if (result.canAnnounce) setAnnouncing(true);
        router.refresh();
      } catch (error) {
        toast.error(actionErrorMessage(error, 'No se pudo cambiar el estado del evento'));
      }
    });

  const announce = () =>
    startTransition(async () => {
      try {
        await announceEvent(eventId);
        toast.success('Anuncio enviado a la comunidad');
        setAnnouncing(false);
        router.refresh();
      } catch (error) {
        setAnnouncing(false);
        toast.error(actionErrorMessage(error, 'No se pudo enviar el anuncio'));
      }
    });

  return (
    <>
      <div
        className={cn(
          'mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border px-3 py-2 font-mono text-xs',
          isDraft
            ? 'border-dashed border-amber-500/60 bg-amber-500/5'
            : 'border-pcnGreen-200 text-muted-foreground',
        )}
      >
        <p>
          {isDraft ? (
            <>
              <span className="text-amber-600 dark:text-amber-400">borrador</span>
              {
                ' — solo lo ven quienes pueden editarlo. No sale en /eventos ni acepta inscripciones.'
              }
            </>
          ) : (
            <>
              <span className="text-pcnGreen">publicado</span>
              {announcedAt ? (
                <>
                  {' · anunciado a la comunidad el '}
                  <LocalDate date={announcedAt} />
                </>
              ) : (
                isUpcoming && ' · todavía no se anunció a la comunidad'
              )}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {canAnnounce && (
            <Button
              variant="pcn"
              size="sm"
              className="h-8 gap-1.5"
              disabled={isPending}
              onClick={() => setAnnouncing(true)}
            >
              <Megaphone className="h-3.5 w-3.5" />
              enviarAnuncio();
            </Button>
          )}
          {isDraft ? (
            <Button
              variant="pcn"
              size="sm"
              className="h-8 gap-1.5"
              loading={isPending}
              loadingText="publicando..."
              onClick={() => setDraft(false)}
            >
              <Eye className="h-3.5 w-3.5" />
              publicar();
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              disabled={isPending}
              onClick={() => setDraft(true)}
            >
              <EyeOff className="h-3.5 w-3.5" />
              volverABorrador();
            </Button>
          )}
        </div>
      </div>

      <AlertDialog open={announcing} onOpenChange={(open) => !isPending && setAnnouncing(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Anunciar el evento a la comunidad?</AlertDialogTitle>
            <AlertDialogDescription>
              Recomendado: le llega a todos los miembros de programaConNosotros una notificación en
              la app y un email con &quot;{eventName}&quot;, su fecha y su lugar. Se manda una sola
              vez; si no es el momento, lo podés enviar más tarde desde acá.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>ahora no</AlertDialogCancel>
            <AlertDialogAction
              disabled={isPending}
              onClick={(event) => {
                // Keep the dialog open while it sends.
                event.preventDefault();
                announce();
              }}
            >
              <Megaphone className="mr-1.5 h-3.5 w-3.5" />
              enviar anuncio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
