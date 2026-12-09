import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny';
import sharp from 'sharp';
import { storageStatePath } from './support/data';
import { expect, test } from './support/fixtures';

// El video de cada pantalla del wrapped: su entrada, cuadro por cuadro, como un MP4 que arma el
// navegador con los cuadros que le pide a la ruta de las imágenes (`?t=` milisegundos, y en
// `&video=` de qué video es cada uno). Dura lo que se elige en el menú (5, 10 o 15 segundos, 15
// si no se elige): la entrada y después su último cuadro quieto. Solo lo ve y lo baja un admin.
// Solo lee: no hace falta crear datos.

const FPS = 30;
/** Los segundos que dura el video si no se elige otra cosa. */
const DEFAULT_SECONDS = 15;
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
const durations = (page: Page) => videos(page).getByRole('group', { name: 'duración' });
const duration = (page: Page, seconds: number) =>
  durations(page).getByRole('menuitemradio', { name: `${seconds} s`, exact: true });

/** La dirección del cuadro `time` del video `video` de la pantalla cuya imagen está en `path`. */
const frameOf = (path: string, time: number | string, video: string) =>
  `${path}?t=${time}&video=${video}`;

/**
 * Va a la pantalla que muestra `heading` y la deja en pausa. El texto tiene que ser justo ese
 * y estar visible: uno que solo lo contiene o una copia oculta no cuentan. Recorre las
 * pantallas una sola vez, de la primera a la última, y si ninguna lo muestra falla diciendo qué
 * texto buscaba y en cuántas pantallas.
 */
const goTo = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  const screens = Number(await progress(page).getAttribute('aria-valuemax'));
  const title = page.getByText(heading, { exact: true }).filter({ visible: true });
  for (let screen = 1; screen <= screens; screen++) {
    // La pantalla ya cambió antes de mirar si es la que se busca.
    await expect(activeSegments(page)).toHaveCount(screen);
    if (await title.count()) {
      await page.keyboard.press(' ');
      return;
    }
    if (screen < screens) await page.keyboard.press('ArrowRight');
  }
  throw new Error(
    `Ninguna de las ${screens} pantallas de /wrapped/2026 muestra el texto "${heading}"`,
  );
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

/** Cuántos cuadros se le piden al servidor para una entrada de `entranceMs`: los quietos no. */
const entranceFrames = (entranceMs: number) => Math.ceil((entranceMs * FPS) / 1000) + 1;

/** Si no hay nada dibujado entre las filas `from` y `to` de un PNG. */
const isBlank = async (png: Buffer, from: number, to: number) => {
  const { data } = await sharp(png)
    .extract({ left: 0, top: from, width: 1080, height: to - from })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data.every((value) => value < 8);
};

/** Las filas `from` a `to` de un PNG, en grises. */
const rowsOf = async (png: Buffer, from: number, to: number) =>
  sharp(png)
    .extract({ left: 0, top: from, width: 1080, height: to - from })
    .greyscale()
    .raw()
    .toBuffer();

const sum = (values: Buffer) => values.reduce((total, value) => total + value, 0);

/** Las filas que son de la pantalla en cada formato: entre la cabecera (o el margen) y el pie. */
const SCREEN_ROWS = { post: [72, 1150], story: [380, 1570] } as const;
/** Las filas del pie en cada formato: de su línea para abajo. */
const FOOTER_ROWS = { post: [1180, 1350], story: [1575, 1920] } as const;
/** Lo que tarda el pie en aparecer, al final de la entrada: diez cuadros. */
const FOOTER_FADE_MS = 333;

test.describe('as an admin', () => {
  test.use({ storageState: storageStatePath('admin') });

  test('the export menu has the command, the images and, under a rule, the videos, each as a post and a story with its size', async ({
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

  test('with the focus on "10 s" inside the open export menu the right and left arrows keep the screen, the menu open and the focus on that button; with the focus on the icon, outside the menu, the right arrow goes on to the next screen', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    const position = await activeSegments(page).count();
    await exportIcon(page).click();
    await duration(page, 10).focus();
    await expect(duration(page, 10)).toBeFocused();

    for (const arrow of ['ArrowRight', 'ArrowLeft']) {
      await page.keyboard.press(arrow);
      // Una pantalla nueva vuelve a montar el menú, y el botón perdería el foco.
      await expect(duration(page, 10)).toBeFocused();
      await expect(activeSegments(page)).toHaveCount(position);
      await expect(
        page.getByText('// conversaciones', { exact: true }).filter({ visible: true }),
      ).toHaveCount(1);
      await expect(exportMenu(page)).toBeVisible();
    }

    // Con el foco en el ícono, fuera del menú abierto, la flecha es de la historia.
    await exportIcon(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(activeSegments(page)).toHaveCount(position + 1);
  });

  for (const [format, height] of FORMATS) {
    test(`with nothing chosen downloads a 15 second MP4 ${format} of 1080×${height}, named after the screen: only the frames of the entrance are asked for, two at once at most and all with the same id, and the last one stays still; meanwhile the menu shows the percentage with the rest off, and at the end it is at rest and still open`, async ({
      page,
    }) => {
      test.slow();
      await goTo(page, '// conversaciones');
      const position = await activeSegments(page).count();
      const first = await page.request.get(
        frameOf(`/wrapped/2026/export/${position}/${format}`, 0, randomUUID()),
      );
      const entranceMs = Number(first.headers()['x-wrapped-entrance-ms']);
      expect(entranceMs).toBeGreaterThan(0);

      // Los cuadros que pide el navegador: nunca más de dos a la vez.
      let open = 0;
      let mostOpen = 0;
      const asked: string[] = [];
      const ids = new Set<string | null>();
      page.on('request', (request) => {
        if (!request.url().includes('/export/')) return;
        const query = new URL(request.url()).searchParams;
        asked.push(`?t=${query.get('t')}`);
        ids.add(query.get('video'));
        mostOpen = Math.max(mostOpen, ++open);
      });
      page.on('requestfinished', (request) => {
        if (request.url().includes('/export/')) open--;
      });

      await exportIcon(page).click();
      const other = format === 'post' ? 'story' : 'post';
      const downloading = page.waitForEvent('download', { timeout: 90_000 });
      await videoRow(page, format).click();

      // Mientras se genera: el porcentaje en lugar del tamaño, y el otro video y las
      // duraciones apagados.
      await expect(videoRow(page, format)).toHaveText(new RegExp(`^${format}\\d+%$`));
      await expect(videoRow(page, format)).toHaveAttribute('aria-busy', 'true');
      await expect(videoRow(page, other)).toBeDisabled();
      for (const seconds of [5, 10, 15]) await expect(duration(page, seconds)).toBeDisabled();

      const download = await downloading;
      const number = String(position).padStart(2, '0');
      expect(download.suggestedFilename()).toBe(
        `wrapped-2026-${number}-conversaciones-${format}.mp4`,
      );
      const video = await readVideo(await readFile(await download.path()));
      expect(video).toMatchObject({ mp4: 'MP4', codec: 'avc', width: 1080, height });
      // Sin elegir nada dura 15 segundos justos: la entrada y su último cuadro quieto.
      expect(video.frames).toBe(DEFAULT_SECONDS * FPS);
      expect(video.frames).toBe(450);
      expect(video.duration).toBeCloseTo(DEFAULT_SECONDS, 1);
      expect(video.fps).toBeCloseTo(FPS, 0);

      // Al servidor solo se le piden los cuadros de la entrada.
      expect(mostOpen).toBeLessThanOrEqual(2);
      expect(asked[0]).toBe('?t=0');
      expect(asked).toHaveLength(entranceFrames(entranceMs));
      expect(asked).toContain(`?t=${entranceMs}`);
      // Todos sus cuadros dicen de qué video son, con un identificador propio.
      expect(ids.size).toBe(1);
      expect([...ids][0]).toMatch(/^[0-9a-f-]{36}$/);

      // Terminado, el menú vuelve al reposo y sigue abierto.
      await expect(videoRow(page, format)).toHaveText(`${format}1080×${height}`);
      await expect(videoRow(page, other)).toBeEnabled();
      await expect(duration(page, 5)).toBeEnabled();
      await expect(exportMenu(page)).toBeVisible();
    });
  }

  test('the durations are three buttons of the same width, at least 24 px high, 6 px apart, in line with the text of the rows, under the row "duración" and above the videos, with 15 s chosen in the green of the icon, the others dim, and text of 11 px centred', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    await exportIcon(page).click();
    const options = durations(page).getByRole('menuitemradio');
    await expect(options).toHaveText(['5 s', '10 s', '15 s']);
    await expect(duration(page, 15)).toHaveAttribute('aria-checked', 'true');
    await expect(duration(page, 5)).toHaveAttribute('aria-checked', 'false');
    await expect(duration(page, 10)).toHaveAttribute('aria-checked', 'false');

    // La historia se dibuja a escala según la ventana: las medidas se llevan a los px del menú.
    const scale = await exportMenu(page).evaluate(
      (menu) => menu.getBoundingClientRect().width / (menu as HTMLElement).offsetWidth,
    );
    const boxOf = async (locator: Locator) => {
      const box = (await locator.boundingBox())!;
      return {
        x: box.x / scale,
        y: box.y / scale,
        width: box.width / scale,
        height: box.height / scale,
      };
    };
    const [five, ten, fifteen] = await Promise.all(
      [5, 10, 15].map((seconds) => boxOf(duration(page, seconds))),
    );
    const label = await boxOf(durations(page).getByText('duración'));
    const name = await boxOf(videoRow(page, 'post').locator('span').first());
    const size = await boxOf(videoRow(page, 'post').locator('span').last());
    const menu = await boxOf(exportMenu(page));

    // Los tres iguales, en una línea, con 6 px entre uno y otro.
    for (const box of [five, ten, fifteen]) {
      expect(box.width).toBeCloseTo(five.width, 1);
      expect(box.y).toBeCloseTo(five.y, 1);
    }
    // El alto es el propio de cada botón, sin la escala de la ventana.
    for (const seconds of [5, 10, 15]) {
      const height = await duration(page, seconds).evaluate(
        (button) => (button as HTMLElement).offsetHeight,
      );
      expect(height).toBeGreaterThanOrEqual(24);
    }
    expect(ten.x - (five.x + five.width)).toBeCloseTo(6, 1);
    expect(fifteen.x - (ten.x + ten.width)).toBeCloseTo(6, 1);
    // Empiezan y terminan donde el texto de las filas: a 12 px de cada borde del menú por dentro.
    expect(five.x).toBeCloseTo(name.x, 1);
    // La fila "duración" es una fila más: su caja ocupa el ancho del menú y su texto va a 12 px.
    expect(label.x).toBeCloseTo(menu.x + 1, 1);
    await expect(durations(page).getByText('duración')).toHaveCSS('padding-left', '12px');
    expect(fifteen.x + fifteen.width).toBeCloseTo(size.x + size.width, 1);
    expect(five.x - (menu.x + 1)).toBeCloseTo(12, 1);
    expect(menu.x + menu.width - 1 - (fifteen.x + fifteen.width)).toBeCloseTo(12, 1);
    // La fila "duración" arriba, los botones debajo y después las filas de los videos.
    expect(five.y).toBeGreaterThanOrEqual(label.y + label.height);
    expect(name.y).toBeGreaterThanOrEqual(five.y + five.height);

    // El elegido en el verde del ícono; los otros, apagados. Texto de 11 px, centrado.
    const green = await exportIcon(page).evaluate((icon) => getComputedStyle(icon).color);
    await expect(duration(page, 15)).toHaveCSS('color', green);
    await expect(duration(page, 15)).toHaveCSS('border-top-color', green);
    for (const seconds of [5, 10]) {
      await expect(duration(page, seconds)).toHaveCSS('color', 'rgb(138, 138, 138)');
      await expect(duration(page, seconds)).toHaveCSS('border-top-color', 'rgb(38, 38, 38)');
    }
    for (const seconds of [5, 10, 15]) {
      await expect(duration(page, seconds)).toHaveCSS('font-size', '11px');
      await expect(duration(page, seconds)).toHaveCSS('justify-content', 'center');
    }
  });

  test('a duration is chosen with a click, Enter or the space bar, with a green outline on the one focused with the keyboard, without closing the menu or starting a video', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    let frames = 0;
    page.on('request', (request) => {
      if (request.url().includes('/export/')) frames++;
    });
    await exportIcon(page).click();
    await duration(page, 5).click();
    await expect(duration(page, 5)).toHaveAttribute('aria-checked', 'true');
    await expect(duration(page, 15)).toHaveAttribute('aria-checked', 'false');

    await duration(page, 10).focus();
    await page.keyboard.press('Enter');
    await expect(duration(page, 10)).toHaveAttribute('aria-checked', 'true');
    await expect(duration(page, 5)).toHaveAttribute('aria-checked', 'false');

    await duration(page, 15).focus();
    await page.keyboard.press(' ');
    await expect(duration(page, 15)).toHaveAttribute('aria-checked', 'true');
    // Con el teclado se ve dónde está el foco: un contorno de 1 px en el verde del ícono, no el
    // del navegador.
    const green = await exportIcon(page).evaluate((icon) => getComputedStyle(icon).color);
    await expect(duration(page, 15)).toHaveCSS('outline-style', 'solid');
    await expect(duration(page, 15)).toHaveCSS('outline-width', '1px');
    await expect(duration(page, 15)).toHaveCSS('outline-color', green);
    await expect(duration(page, 15)).toHaveCSS('outline-offset', '2px');

    await expect(exportMenu(page)).toBeVisible();
    await expect(videoRow(page, 'post')).toHaveText('post1080×1350');
    expect(frames).toBe(0);
  });

  test('with "5 s" chosen the post video, named after the screen, is a 1080×1350 MP4 of 150 frames at 30 a second, 5 seconds long, and only the frames of the entrance are asked for', async ({
    page,
  }) => {
    test.slow();
    await goTo(page, '// conversaciones');
    const position = await activeSegments(page).count();
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/export/')) asked.push(request.url());
    });
    await exportIcon(page).click();
    await duration(page, 5).click();
    const downloading = page.waitForEvent('download', { timeout: 90_000 });
    await videoRow(page, 'post').click();
    const download = await downloading;
    const number = String(position).padStart(2, '0');
    expect(download.suggestedFilename()).toBe(`wrapped-2026-${number}-conversaciones-post.mp4`);
    const video = await readVideo(await readFile(await download.path()));
    expect(video).toMatchObject({ mp4: 'MP4', codec: 'avc', width: 1080, height: 1350 });
    expect(video.frames).toBe(150);
    expect(video.duration).toBeCloseTo(5, 1);
    expect(video.fps).toBeCloseTo(FPS, 0);
    // Los cuadros pedidos son los de la entrada, dure lo que dure el video.
    const entranceMs = Number(
      (
        await page.request.get(frameOf(`/wrapped/2026/export/${position}/post`, 0, randomUUID()))
      ).headers()['x-wrapped-entrance-ms'],
    );
    expect(asked).toHaveLength(entranceFrames(entranceMs));
  });

  test('the duration chosen is still chosen on the next screen, when the menu is opened there, with no video asked for', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    const position = await activeSegments(page).count();
    let frames = 0;
    page.on('request', (request) => {
      if (request.url().includes('/export/')) frames++;
    });
    await exportIcon(page).click();
    await duration(page, 5).click();
    await expect(duration(page, 5)).toHaveAttribute('aria-checked', 'true');
    // Se cierra el menú, se pasa a la pantalla siguiente y se lo abre ahí.
    await exportIcon(page).click();
    await expect(exportMenu(page)).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(activeSegments(page)).toHaveCount(position + 1);
    await exportIcon(page).click();
    await expect(duration(page, 5)).toHaveAttribute('aria-checked', 'true');
    await expect(duration(page, 10)).toHaveAttribute('aria-checked', 'false');
    await expect(duration(page, 15)).toHaveAttribute('aria-checked', 'false');
    expect(frames).toBe(0);
  });

  test('offers to try again when a frame fails on the server, and makes the video then', async ({
    page,
  }) => {
    test.slow();
    await goTo(page, '// conversaciones');
    let failed = false;
    await page.route(/\/export\/\d+\/post\?t=\d+&video=/, async (route) => {
      if (!failed && !route.request().url().includes('?t=0&')) {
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

  test('says it failed, with nothing to press, when the route answers the frames with a 404', async ({
    page,
  }) => {
    await goTo(page, '// conversaciones');
    await page.route(/\/export\/\d+\/story\?t=\d+&video=/, (route) =>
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

  test('every screen starts with nothing of it, brings its footer in at the end and ends on its image, in both formats', async ({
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
        const video = randomUUID();
        const image = await page.request.get(path);
        const first = await page.request.get(frameOf(path, 0, video));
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
        const last = await page.request.get(frameOf(path, entranceMs, video));
        expect((await last.body()).equals(await image.body()), name).toBe(true);
        const past = await page.request.get(frameOf(path, 60000, video));
        expect((await past.body()).equals(await image.body()), name).toBe(true);
        // A mitad de camino todavía falta algo.
        const middle = await page.request.get(frameOf(path, Math.round(entranceMs / 2), video));
        expect((await middle.body()).equals(await image.body()), name).toBe(false);

        // El pie no está mientras entran las piezas: ni en 0 ni con la última ya puesta, cuando
        // la pantalla es la de la imagen.
        const [footFrom, footTo] = FOOTER_ROWS[format];
        const whole = await rowsOf(await image.body(), footFrom, footTo);
        expect(sum(whole), name).toBeGreaterThan(0);
        expect(await isBlank(await first.body(), footFrom, footTo), name).toBe(true);
        const before = await page.request.get(frameOf(path, entranceMs - FOOTER_FADE_MS, video));
        expect(await isBlank(await before.body(), footFrom, footTo), name).toBe(true);
        const above = await rowsOf(await image.body(), 0, footFrom);
        expect((await rowsOf(await before.body(), 0, footFrom)).equals(above), name).toBe(true);

        // A mitad del fundido está a medio aparecer, en su lugar, y nada más cambia.
        const fading = await page.request.get(
          frameOf(path, entranceMs - Math.round(FOOTER_FADE_MS / 2), video),
        );
        const half = await rowsOf(await fading.body(), footFrom, footTo);
        expect(sum(half), name).toBeGreaterThan(sum(whole) * 0.3);
        expect(sum(half), name).toBeLessThan(sum(whole) * 0.7);
        expect(
          half.every(
            (value, index) => value <= whole[index] + 2 && (value < 8 || whole[index] > 0),
          ),
          name,
        ).toBe(true);
        expect((await rowsOf(await fading.body(), 0, footFrom)).equals(above), name).toBe(true);
      }
    }
  });

  test('a time that is not one, or a screen that does not exist, is a 404', async ({ page }) => {
    const video = randomUUID();
    for (const time of ['', 'abc', '-1', '1.5', '60001', '1e3']) {
      const path = frameOf('/wrapped/2026/export/1/post', time, video);
      expect((await page.request.get(path)).status(), path).toBe(404);
    }
    const missing = frameOf('/wrapped/2026/export/13/post', 0, video);
    expect((await page.request.get(missing)).status()).toBe(404);
  });

  test('a frame that does not say which video it is of, or says it badly, is a 404', async ({
    page,
  }) => {
    const path = '/wrapped/2026/export/1/post';
    for (const query of ['?t=0', '?t=33', '?t=0&video=', '?t=0&video=mine', '?t=0&video=1']) {
      expect((await page.request.get(`${path}${query}`)).status(), query).toBe(404);
    }
  });

  test('two videos of the same screen and format at once are each drawn from its own, and a frame of a video never started asks to start again', async ({
    page,
  }) => {
    const path = '/wrapped/2026/export/5/story';
    const [one, other] = [randomUUID(), randomUUID()];
    const image = await (await page.request.get(path)).body();
    const firsts = await Promise.all(
      [one, other].map((video) => page.request.get(frameOf(path, 0, video))),
    );
    expect(firsts.map((first) => first.status())).toEqual([200, 200]);
    const entranceMs = Number(firsts[0].headers()['x-wrapped-entrance-ms']);
    // Los cuadros de los dos, mezclados: cada uno sale entero.
    const lasts = await Promise.all(
      [one, other, one, other].map((video) => page.request.get(frameOf(path, entranceMs, video))),
    );
    for (const last of lasts) {
      expect(last.status()).toBe(200);
      expect((await last.body()).equals(image)).toBe(true);
    }

    // Un video que nunca empezó no tiene de dónde dibujarse: un error que se puede reintentar.
    const lost = await page.request.get(frameOf(path, 33, randomUUID()));
    expect(lost.status()).toBe(503);
    expect(lost.headers()['cache-control']).toBe('private, no-store');
    // Y su identificador no sirve para otra pantalla ni otro formato.
    expect((await page.request.get(frameOf('/wrapped/2026/export/5/post', 33, one))).status()).toBe(
      503,
    );
  });

  test('offers to try again when the server no longer has what it prepared for the video, and the retry is downloaded as another video with its own id', async ({
    page,
  }) => {
    test.slow();
    await goTo(page, '// conversaciones');
    // El servidor perdió lo del primer video a mitad de camino: uno de sus cuadros da 503.
    let lost = false;
    await page.route(/\/export\/\d+\/post\?t=\d+&video=/, async (route) => {
      if (!lost && !route.request().url().includes('?t=0&')) {
        lost = true;
        return route.fulfill({ status: 503, body: 'Service Unavailable' });
      }
      return route.continue();
    });
    const ids = new Set<string | null>();
    page.on('request', (request) => {
      if (request.url().includes('/export/')) {
        ids.add(new URL(request.url()).searchParams.get('video'));
      }
    });
    await exportIcon(page).click();
    await videoRow(page, 'post').click();
    await expect(videoRow(page, 'post')).toHaveText('postreintentar');
    const downloading = page.waitForEvent('download', { timeout: 90_000 });
    await videoRow(page, 'post').click();
    expect((await downloading).suggestedFilename()).toMatch(/-conversaciones-post\.mp4$/);
    // El reintento es otro video: empieza de nuevo con su propio identificador.
    expect(ids.size).toBe(2);
  });

  test('the video goes on with the menu closed while the screen changes, with the arrows and by itself, until it is downloaded', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await goTo(page, '// conversaciones');
    const position = await activeSegments(page).count();
    // Los cuadros que siguen al primero esperan a que la historia haya avanzado sola.
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/export\/\d+\/story\?t=\d+&video=/, async (route) => {
      if (!route.request().url().includes('?t=0&')) await released;
      return route.continue();
    });

    await exportIcon(page).click();
    const downloading = page.waitForEvent('download', { timeout: 90_000 });
    await videoRow(page, 'story').click();
    await expect(videoRow(page, 'story')).toHaveAttribute('aria-busy', 'true');
    // Se cierra el menú y la historia sigue.
    await exportIcon(page).click();
    await expect(exportMenu(page)).toHaveCount(0);

    // Con la flecha, a la pantalla siguiente.
    await page.keyboard.press('ArrowRight');
    await expect(activeSegments(page)).toHaveCount(position + 1);
    // Y sola, a la que le sigue.
    await expect(activeSegments(page)).toHaveCount(position + 2, { timeout: 30_000 });

    // En otra pantalla, mientras tanto, no se puede pedir otro video.
    await exportIcon(page).click();
    await expect(videoRow(page, 'post')).toBeDisabled();
    await expect(videoRow(page, 'story')).toBeDisabled();
    await expect(videoRow(page, 'story')).toHaveText('story1080×1920');

    release();
    const download = await downloading;
    const number = String(position).padStart(2, '0');
    expect(download.suggestedFilename()).toBe(`wrapped-2026-${number}-conversaciones-story.mp4`);
    const video = await readVideo(await readFile(await download.path()));
    expect(video).toMatchObject({ mp4: 'MP4', codec: 'avc', width: 1080, height: 1920 });
    // Terminado, las filas de esta pantalla quedan libres.
    await expect(videoRow(page, 'post')).toBeEnabled();
    await expect(videoRow(page, 'story')).toBeEnabled();
  });
});

test.describe('as a member who is not an admin', () => {
  test.use({ storageState: storageStatePath('member') });

  test('the frames of the videos are a 404', async ({ page }) => {
    for (const [format] of FORMATS) {
      const frame = frameOf(`/wrapped/2026/export/1/${format}`, 0, randomUUID());
      expect((await page.request.get(frame)).status()).toBe(404);
    }
  });
});

test.describe('without a session', () => {
  test('the frames of the videos are a 404', async ({ page }) => {
    for (const [format] of FORMATS) {
      const frame = frameOf(`/wrapped/2026/export/1/${format}`, 0, randomUUID());
      expect((await page.request.get(frame)).status()).toBe(404);
    }
  });
});
