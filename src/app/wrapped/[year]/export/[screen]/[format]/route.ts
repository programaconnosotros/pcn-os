import { z } from 'zod';
import { getAdminUser } from '@/lib/admin';
import {
  EXPORT_FORMAT_NAMES,
  EXPORT_FORMATS,
  exportFileName,
  type ExportFormat,
} from '@/lib/wrapped/export';
import { inDrawingTurn, keepForFrames, keptForFrames } from '@/lib/wrapped/export-frames';
import {
  drawWrappedExport,
  prepareWrappedExport,
  renderWrappedExport,
  type ExportFit,
  type PreparedExport,
} from '@/lib/wrapped/export-image';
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

/** `?t=`: milliseconds into the entrance of the screen, to get one frame of it. */
const timeSchema = z
  .string()
  .regex(/^\d{1,5}$/)
  .transform(Number)
  .pipe(z.number().max(60_000));

/** `&video=`: which video a frame is of, an id the browser makes up for each one. */
const videoSchema = z.uuid();

const notFound = () => new Response('No encontrado', { status: 404 });
/** For a frame whose video has to start again: an error the browser offers to try again after. */
const startAgain = () =>
  new Response('Service Unavailable', {
    status: 503,
    headers: { 'Cache-Control': 'private, no-store' },
  });

/** The screen in `position` (from 1) with what its image is drawn from, or null without it. */
const exportInput = async (year: number, position: number, format: ExportFormat) => {
  const screens = await loadWrappedScreens(year);
  const screen = screens[position - 1];
  if (!screen) return null;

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
  return {
    screen,
    format,
    pictures: { logo, picture },
    name: cierre?.name ?? '',
    brand: portada?.title ?? '',
    address: cierre ? `${cierre.site}/wrapped/${year}` : '',
    note: screen.note,
  };
};

const pngResponse = (png: Buffer, fileName: string, fit: ExportFit, entranceMs?: number) =>
  new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'private, no-store',
      // How the screen went in: its zoom, the lines it lost to fit, and whether it did fit.
      'X-Wrapped-Fit': `zoom=${fit.zoom}; lost=${fit.level}; ${fit.fits ? 'whole' : 'cut'}`,
      // For a frame: how long the entrance is, so whoever asks knows which frames there are.
      ...(entranceMs !== undefined && { 'X-Wrapped-Entrance-Ms': String(entranceMs) }),
    },
  });

type Context = { params: Promise<{ year: string; screen: string; format: string }> };

// A screen of the wrapped as an image for social networks (a post or a story), downloaded as a
// PNG. Only for admins: anyone else gets the same 404 as an address that doesn't exist. The
// image is drawn from the same screens the page shows. Only reads.
//
// With `?t=` the answer is one frame of the video of the screen: its entrance that many
// milliseconds in, with nothing of the screen at 0 and the image itself at the end. The browser
// asks for the frames and makes the video (src/components/wrapped/export-video.ts), and says in
// `&video=` which video each frame is of: the frame at 0 prepares the screen for that video and
// the rest are drawn from it, so two videos of the same screen never share what they are drawn
// from. A frame whose video has nothing prepared any more is a 503: that video starts again.
export async function GET(request: Request, { params }: Context) {
  if (!(await getAdminUser())) return notFound();

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return notFound();
  const year = parseWrappedYear(parsed.data.year, new Date());
  if (year === null) return notFound();
  const format = parsed.data.format as ExportFormat;
  const position = parsed.data.screen;

  const rawTime = new URL(request.url).searchParams.get('t');
  if (rawTime === null) {
    const input = await exportInput(year, position, format);
    if (!input) return notFound();
    const { png, fit } = await renderWrappedExport(input);
    return pngResponse(png, exportFileName(year, position, input.screen.kind, format), fit);
  }

  const time = timeSchema.safeParse(rawTime);
  const video = videoSchema.safeParse(new URL(request.url).searchParams.get('video'));
  if (!time.success || !video.success) return notFound();
  // Frames wait for their turn: only a few are drawn at once in the whole server, however many
  // videos are being made. The image, above, is one drawing and doesn't wait.
  const frame = await inDrawingTurn(async () => {
    // The screens, the pictures and the fit are the same for every frame: the first frame works
    // them out and the rest of the video reuses them, and only them.
    const key = `${year}/${position}/${format}/${video.data}`;
    const kept =
      time.data === 0
        ? keepForFrames(key, async () => {
            const input = await exportInput(year, position, format);
            return input && prepareWrappedExport(input);
          })
        : keptForFrames<PreparedExport>(key);
    if (!kept) return 'gone' as const;
    const prepared = await kept;
    return prepared && { prepared, png: await drawWrappedExport(prepared, time.data) };
  });
  if (frame === 'gone') return startAgain();
  if (!frame) return notFound();
  return pngResponse(
    frame.png,
    exportFileName(year, position, frame.prepared.screen.kind, format),
    frame.prepared.fit,
    frame.prepared.entranceMs,
  );
}
