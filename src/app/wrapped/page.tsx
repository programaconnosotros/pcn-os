import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { defaultWrappedYear } from '@/lib/wrapped/year';

// Depende de la fecha de hoy: sin esto el build la resolvería con la del build.
export default async function WrappedIndexPage() {
  await connection();
  redirect(`/wrapped/${defaultWrappedYear(new Date())}`);
}
