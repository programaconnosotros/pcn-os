import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny';
import sharp from 'sharp';
import { storageStatePath } from './support/data';
import { expect, test } from './support/fixtures';

// El video de cada pantalla del wrapped: su entrada, cuadro por cuadro, como un MP4 que arma el
// navegador con los cuadros que le pide a la ruta de las imágenes (`?t=` milisegundos). Solo lo
// ve y lo baja un admin. Solo lee: no hace falta crear datos.

const FPS = 30;
/** Los cuadros que el último queda quieto al final: dos segundos. */
const HOLD_FRAMES = 60;
const FORMATS = [
  ['post', 1350],
  ['story', 1920],
] as const;

const progress = (page: Page) => page.getByRole('progressbar');
const activeSegments = (page: Page) => progress(page).locator('[data-active]');
const exportIcon = (page: Page) => page.getByRole('button', { name: 'Descargar', exact: true });
const exportMenu = (page: Page) => page.getByRole('menu');
const videos = (page: Page) => exportMenu(page).getByRole('group', { name: '// video' });
const videoRow = (page: Page, format: string) =>
  videos(page).getByRole('menuitem', { name: new RegExp(`^${format}`) });

/** Va a la pantalla que tiene `heading` y la deja en pausa. */
const goTo = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  while (!(await page.getByText(heading).count())) await page.keyboard.press('ArrowRight');
  await page.keyboard.press(' ');
};

/** El tamaño, la duración y los cuadros de un MP4, y si su video es H.264. */
const readVideo = async (file: Buffer) => {
  const input = new Input({ formats: ALL_FORMATS, source: new BufferSource(file) });
  const track = (await input.getPrimaryVideoTrack())!;
  const stats = await track.computePacketStats();
  return {
    mp4: (await input.getFormat()).name,
    codec: track.codec,
    width: track.displayWidth,
    height: track.displayHeight,
    duration: await input.computeDuration(),
    frames: stats.packetCount,
    fps: stats.averagePacketRate,
  };
};

/** Cuántos cuadros tiene el video de una entrada de `entranceMs`: los de la entrada y los quietos. */
const framesOf = (entranceMs: number) => Math.ceil((entranceMs * FPS) / 1000) + 1 + HOLD_FRAMES;

/** Si no hay nada dibujado entre las filas `from` y `to` de un PNG. */
const isBlank = async (png: Buffer, from: number, to: number) => {
  const { data } = await sharp(png)
    .extract({ left: 0, top: from, width: 1080, height: to - from })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data.every((value) => value < 8);
};

/** Las filas que son de la pantalla en cada formato: entre la cabecera (o el margen) y el pie. */
const SCREEN_ROWS = { post: [72, 1150], story: [380, 1570] } as const;

test.describe('as an admin', () => {
  test.use({ storageState: storageStatePath('admin') });

  test('the export menu has the images and the videos, each as a post and a story', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    await exportIcon(page).click();
    await expect(exportMenu(page).getByText('$ wrapped --export')).toBeVisible();
    await expect(
      exportMenu(page).getByRole('group', { name: '// imagen' }).getByRole('menuitem'),
    ).toHaveText(['post1080×1350', 'story1080×1920']);
    await expect(videos(page).getByRole('menuitem')).toHaveText([
      'post1080×1350',
      'story1080×1920',
    ]);
    // Las imágenes arriba, la línea y los videos debajo.
    const image = await exportMenu(page).getByText('// imagen').boundingBox();
    const video = await exportMenu(page).getByText('// video').boundingBox();
    expect(video!.y).toBeGreaterThan(image!.y);
    await expect(videos(page)).toHaveCSS('border-top-width', '1px');
  });

  for (const [format, height] of FORMATS) {
    test(`downloads the entrance of the screen being shown as an MP4 ${format} of 1080×${height}`, async ({
      page,
    }) => {
      test.slow();
      await goTo(page, '// conversaciones');
      const position = await activeSegments(page).count();
      const first = await page.request.get(`/wrapped/2026/export/${position}/${format}?t=0`);
      const entranceMs = Number(first.headers()['x-wrapped-entrance-ms']);
      expect(entranceMs).toBeGreaterThan(0);

      // Los cuadros que pide el navegador: nunca más de dos a la vez.
      let open = 0;
      let mostOpen = 0;
      const asked: string[] = [];
      page.on('request', (request) => {
        if (!request.url().includes('/export/')) return;
        asked.push(new URL(request.url()).search);
        mostOpen = Math.max(mostOpen, ++open);
      });
      page.on('requestfinished', (request) => {
        if (request.url().includes('/export/')) open--;
      });

      await exportIcon(page).click();
      const other = format === 'post' ? 'story' : 'post';
      const downloading = page.waitForEvent('download', { timeout: 90_000 });
      await videoRow(page, format).click();

      // Mientras se genera: el porcentaje en lugar del tamaño, y el otro video apagado.
      await expect(videoRow(page, format)).toHaveText(new RegExp(`^${format}\\d+%$`));
      await expect(videoRow(page, format)).toHaveAttribute('aria-busy', 'true');
      await expect(videoRow(page, other)).toBeDisabled();

      const download = await downloading;
      const number = String(position).padStart(2, '0');
      expect(download.suggestedFilename()).toBe(
        `wrapped-2026-${number}-conversaciones-${format}.mp4`,
      );
      const video = await readVideo(await readFile(await download.path()));
      expect(video).toMatchObject({ mp4: 'MP4', codec: 'avc', width: 1080, height });
      expect(video.frames).toBe(framesOf(entranceMs));
      expect(video.duration).toBeCloseTo(framesOf(entranceMs) / FPS, 1);
      expect(video.fps).toBeCloseTo(FPS, 0);

      expect(mostOpen).toBeLessThanOrEqual(2);
      expect(asked[0]).toBe('?t=0');
      expect(asked).toHaveLength(framesOf(entranceMs) - HOLD_FRAMES);
      expect(asked).toContain(`?t=${entranceMs}`);

      // Terminado, el menú vuelve al reposo y sigue abierto.
      await expect(videoRow(page, format)).toHaveText(`${format}1080×${height}`);
      await expect(videoRow(page, other)).toBeEnabled();
      await expect(exportMenu(page)).toBeVisible();
    });
  }

  test('offers to try again when a frame fails on the server, and makes the video then', async ({
    page,
  }) => {
    test.slow();
    await goTo(page, '// conversaciones');
    let failed = false;
    await page.route(/\/export\/\d+\/post\?t=\d+$/, async (route) => {
      if (!failed && !route.request().url().endsWith('?t=0')) {
        failed = true;
        return route.fulfill({ status: 500, body: 'Error' });
      }
      return route.continue();
    });
    await exportIcon(page).click();
    await videoRow(page, 'post').click();
    await expect(videoRow(page, 'post')).toHaveText('postreintentar');
    await expect(videoRow(page, 'post')).toBeEnabled();
    const downloading = page.waitForEvent('download', { timeout: 90_000 });
    await videoRow(page, 'post').click();
    expect((await downloading).suggestedFilename()).toMatch(/-conversaciones-post\.mp4$/);
  });

  test('says it failed, with nothing to press, when the route does not answer the frames', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    await page.route(/\/export\/\d+\/story\?t=\d+$/, (route) =>
      route.fulfill({ status: 404, body: 'No encontrado' }),
    );
    await exportIcon(page).click();
    await videoRow(page, 'story').click();
    await expect(videoRow(page, 'story')).toHaveText('storyfalló');
    await expect(videoRow(page, 'story')).toBeDisabled();
    await expect(videoRow(page, 'post')).toBeEnabled();
  });

  test('has no videos in a browser that cannot encode them', async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as { VideoEncoder?: unknown }).VideoEncoder;
    });
    await goTo(page, '// conversaciones');
    await exportIcon(page).click();
    await expect(exportMenu(page).getByRole('menuitem')).toHaveText([
      'post1080×1350',
      'story1080×1920',
    ]);
    await expect(exportMenu(page).getByText('// video')).toHaveCount(0);
  });

  test('every screen starts with nothing of it and ends on its image, in both formats', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.goto('/wrapped/2026');
    const screens = await progress(page).locator('> *').count();
    expect(screens).toBe(12);
    for (let position = 1; position <= screens; position++) {
      for (const [format] of FORMATS) {
        const path = `/wrapped/2026/export/${position}/${format}`;
        const name = `${position} ${format}`;
        const image = await page.request.get(path);
        const first = await page.request.get(`${path}?t=0`);
        expect(first.status(), name).toBe(200);
        expect(first.headers()['content-type']).toBe('image/png');
        expect(first.headers()['cache-control']).toBe('private, no-store');
        expect(first.headers()['x-wrapped-fit'], name).toBe(image.headers()['x-wrapped-fit']);
        const entranceMs = Number(first.headers()['x-wrapped-entrance-ms']);
        expect(entranceMs, name).toBeGreaterThan(0);

        // En 0 no hay ninguna pieza de la pantalla; en la imagen sí.
        const [from, to] = SCREEN_ROWS[format];
        expect(await isBlank(await first.body(), from, to), name).toBe(true);
        expect(await isBlank(await image.body(), from, to), name).toBe(false);

        // El último cuadro es la imagen que baja el menú, byte por byte, y pasado el final también.
        const last = await page.request.get(`${path}?t=${entranceMs}`);
        expect((await last.body()).equals(await image.body()), name).toBe(true);
        const past = await page.request.get(`${path}?t=60000`);
        expect((await past.body()).equals(await image.body()), name).toBe(true);
        // A mitad de camino todavía falta algo.
        const middle = await page.request.get(`${path}?t=${Math.round(entranceMs / 2)}`);
        expect((await middle.body()).equals(await image.body()), name).toBe(false);
      }
    }
  });

  test('a time that is not one is a 404', async ({ page }) => {
    for (const time of ['', 'abc', '-1', '1.5', '60001', '1e3']) {
      const path = `/wrapped/2026/export/1/post?t=${time}`;
      expect((await page.request.get(path)).status(), path).toBe(404);
    }
    expect((await page.request.get('/wrapped/2026/export/13/post?t=0')).status()).toBe(404);
  });
});

test.describe('as a member who is not an admin', () => {
  test.use({ storageState: storageStatePath('member') });

  test('the frames of the videos are a 404', async ({ page }) => {
    for (const [format] of FORMATS) {
      expect((await page.request.get(`/wrapped/2026/export/1/${format}?t=0`)).status()).toBe(404);
    }
  });
});

test.describe('without a session', () => {
  test('the frames of the videos are a 404', async ({ page }) => {
    for (const [format] of FORMATS) {
      expect((await page.request.get(`/wrapped/2026/export/1/${format}?t=0`)).status()).toBe(404);
    }
  });
});
