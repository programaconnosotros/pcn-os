import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { OG_CONTENT_TYPE, OG_SIZE, renderTerminalCard } from '@/lib/og/terminal-card';
import { WRAPPED_DESCRIPTION } from '@/lib/wrapped/share';
import { parseWrappedYear } from '@/lib/wrapped/year';

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = WRAPPED_DESCRIPTION;

export default async function Image({ params }: { params: Promise<{ year: string }> }) {
  await connection();
  const year = parseWrappedYear((await params).year, new Date());
  if (year === null) notFound();

  return renderTerminalCard({
    path: `wrapped/${year}`,
    command: `git log --since=${year}-01-01`,
    title: `Wrapped ${year}`,
    description: WRAPPED_DESCRIPTION,
    meta: ['resumen del año'],
  });
}
