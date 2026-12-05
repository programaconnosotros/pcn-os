import { z } from 'zod';
import { getAdminUser } from '@/lib/admin';
import { EXPORT_FORMAT_NAMES, EXPORT_FORMATS, exportFileName } from '@/lib/wrapped/export';
import { renderWrappedExport } from '@/lib/wrapped/export-image';
import { loadExportPicture } from '@/lib/wrapped/export-picture';
import { loadWrappedScreens } from '@/lib/wrapped/load-screens';
import { parseWrappedYear } from '@/lib/wrapped/year';

const LOGO = '/logo.webp';

const paramsSchema = z.object({
  year: z.string().regex(/^\d{4}$/),
  screen: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number),
  format: z.enum(EXPORT_FORMAT_NAMES as [string, ...string[]]),
});

const notFound = () => new Response('No encontrado', { status: 404 });

type Context = { params: Promise<{ year: string; screen: string; format: string }> };

// A screen of the wrapped as an image for social networks (a post or a story), downloaded as a
// PNG. Only for admins: anyone else gets the same 404 as an address that doesn't exist. The
// image is drawn from the same screens the page shows. Only reads.
export async function GET(_request: Request, { params }: Context) {
  if (!(await getAdminUser())) return notFound();

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return notFound();
  const year = parseWrappedYear(parsed.data.year, new Date());
  if (year === null) return notFound();
  const format = parsed.data.format as (typeof EXPORT_FORMAT_NAMES)[number];

  const screens = await loadWrappedScreens(year);
  const screen = screens[parsed.data.screen - 1];
  if (!screen) return notFound();

  // The logo, only for a format whose image has a header to show it in. The photo of the biggest
  // event, else its flyer, else none: a picture that can't be had never stops the download.
  const convocante = screen.kind === 'convocante' ? screen : null;
  const [logo, photo] = await Promise.all([
    EXPORT_FORMATS[format].header ? loadExportPicture(LOGO, 'png') : null,
    loadExportPicture(convocante?.photoUrl, 'jpeg'),
  ]);
  const flyer = photo ? null : await loadExportPicture(convocante?.flyerUrl, 'jpeg');
  const picture = photo
    ? { src: photo, kind: 'photo' as const }
    : flyer
      ? { src: flyer, kind: 'flyer' as const }
      : null;

  const portada = screens.find((item) => item.kind === 'portada');
  const cierre = screens.find((item) => item.kind === 'cierre');
  const { png, fit } = await renderWrappedExport({
    screen,
    format,
    pictures: { logo, picture },
    name: cierre?.name ?? '',
    brand: portada?.title ?? '',
    address: cierre ? `${cierre.site}/wrapped/${year}` : '',
    note: screen.note,
  });

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="${exportFileName(year, parsed.data.screen, screen.kind, format)}"`,
      'Cache-Control': 'private, no-store',
      // How the screen went in: its zoom, the lines it lost to fit, and whether it did fit.
      'X-Wrapped-Fit': `zoom=${fit.zoom}; lost=${fit.level}; ${fit.fits ? 'whole' : 'cut'}`,
    },
  });
}
