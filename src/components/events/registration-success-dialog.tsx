'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { StatusMark } from '@/components/ui/status-mark';

type Props = {
  open: boolean;
  onClose: () => void;
  eventName: string;
  // Si viene, la persona quedó en la lista de espera en esa posición
  waitlistPosition?: number | null;
};

export function RegistrationSuccessDialog({ open, onClose, eventName, waitlistPosition }: Props) {
  const isWaitlisted = waitlistPosition != null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-center">
          <StatusMark variant={isWaitlisted ? 'waiting' : 'success'} className="mb-4" />
          <DialogTitle className="text-xl text-balance">
            {isWaitlisted ? 'Estás en la lista de espera' : '¡Te has inscrito exitosamente! 🎉'}
          </DialogTitle>
          <DialogDescription className="text-pretty">
            {isWaitlisted ? (
              <>
                El cupo de <strong>{eventName}</strong> está completo y tu lugar en la fila es el #
                {waitlistPosition}. Si se libera un lugar, te inscribimos automáticamente y te
                avisamos por email.
              </>
            ) : (
              <>
                Ya estás registrado en <strong>{eventName}</strong>. ¡Te esperamos!
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-center pt-2">
          <Button variant="pcn" onClick={onClose}>
            entendido();
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
