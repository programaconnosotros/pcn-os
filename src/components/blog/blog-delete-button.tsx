'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteBlogPost } from '@/actions/blog/blog-posts';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { actionErrorMessage } from '@/lib/rate-limit-messages';

export function BlogDeleteButton({
  id,
  title,
  redirectTo = '/blog/mis-articulos',
}: {
  id: string;
  title: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    setBusy(true);
    try {
      const result = await deleteBlogPost(id);
      if (!result.success) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      toast.success('Artículo eliminado');
      router.push(redirectTo);
      router.refresh();
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo eliminar el artículo'));
      setBusy(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          className="text-red-400 hover:text-red-300"
        >
          <Trash2 className="mr-1.5 size-3.5" />
          eliminar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar este artículo?</AlertDialogTitle>
          <AlertDialogDescription>
            Se va a borrar “{title}” de forma permanente. Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} disabled={busy}>
            {busy ? 'Eliminando...' : 'Eliminar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
