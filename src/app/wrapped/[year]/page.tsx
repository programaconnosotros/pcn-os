import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { WrappedStory } from '@/components/wrapped/wrapped-story';
import { getAdminUser } from '@/lib/admin';
import { loadWrappedScreens } from '@/lib/wrapped/load-screens';
import { WRAPPED_DESCRIPTION } from '@/lib/wrapped/share';
import { parseWrappedYear } from '@/lib/wrapped/year';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://programaconnosotros.com';

type Props = { params: Promise<{ year: string }> };

// The year and the dates are read on every request, so nothing here is prerendered.
const validYear = async (params: Props['params']) => {
  await connection();
  const year = parseWrappedYear((await params).year, new Date());
  if (year === null) notFound();
  return year;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const year = await validYear(params);
  return {
    title: `tree ~/wrapped/${year}`,
    description: WRAPPED_DESCRIPTION,
    openGraph: {
      title: `Wrapped ${year} | programaConNosotros`,
      description: WRAPPED_DESCRIPTION,
      url: `${SITE_URL}/wrapped/${year}`,
      type: 'website',
      siteName: 'programaConNosotros',
    },
    twitter: {
      card: 'summary_large_image',
      title: `Wrapped ${year} | programaConNosotros`,
      description: WRAPPED_DESCRIPTION,
    },
  };
}

// Fuera de (platform): sin sidebar ni PCN OS. Solo lee; no cuenta la visita ni escribe nada.
export default async function WrappedPage({ params }: Props) {
  const year = await validYear(params);
  // Solo un admin puede bajar las imágenes para redes: para el resto la página es la de siempre.
  const [screens, admin] = await Promise.all([loadWrappedScreens(year), getAdminUser()]);

  return (
    <main>
      <WrappedStory screens={screens} exportYear={admin ? year : undefined} />
    </main>
  );
}
