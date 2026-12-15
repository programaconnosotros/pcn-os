import { readFile } from 'node:fs/promises';
import type { Page, Request } from '@playwright/test';
import { storageStatePath } from './support/data';
import { expect, test } from './support/fixtures';

// El wrapped del año (/wrapped/[year]): una historia de pantallas que avanza sola y también se
// recorre con clicks o flechas. Cada pantalla entra como la salida de una terminal. Solo lee: no
// hace falta crear datos.
// La suite corre con prefers-reduced-motion: reduce (playwright.config.ts); los tests de
// animación piden 'no-preference' a propósito, para ver el movimiento de verdad.

const progress = (page: Page) => page.getByRole('progressbar');
const activeSegments = (page: Page) => progress(page).locator('[data-active]');

/** Cuánto se llenó cada segmento de la barra, de 0 a 1. */
const fills = (page: Page) =>
  progress(page)
    .locator('[data-fill]')
    .evaluateAll((segments) =>
      segments.map((segment) => new DOMMatrix(getComputedStyle(segment).transform).a),
    );

/** Frena el reloj de la pantalla actual (la barra espaciadora pausa y reanuda). */
const pause = (page: Page) => page.keyboard.press(' ');

const fits = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector('[class*="select-none"]') as HTMLElement;
    return [...root.querySelectorAll<HTMLElement>('*')].every((element) => {
      const box = element.getBoundingClientRect();
      // Un consejo que no entra entero queda fuera de su contenedor, que lo recorta: no se ve.
      const fortunes = element.closest('[data-wrapped-fortunes]');
      if (fortunes && element !== fortunes) {
        if (box.left >= fortunes.getBoundingClientRect().right) return true;
      }
      return box.width === 0 || (box.bottom <= innerHeight + 1 && box.right <= innerWidth + 1);
    });
  });

/**
 * Dónde quedó el marco: el alto de la barra de progreso, el de la fila del comando y el borde de
 * abajo, y si el contenido de la pantalla se pasa de ese borde.
 */
const frame = (page: Page) =>
  page.evaluate(() => {
    // Al centésimo de píxel: en un lienzo achicado la cuenta deja decimales que no son nada.
    const round = (value: number) => Math.round(value * 100) / 100;
    const top = (selector: string) =>
      round(document.querySelector(selector)!.getBoundingClientRect().top);
    const body = document.querySelector('[data-wrapped-body]')!;
    const bottom = round(body.getBoundingClientRect().bottom);
    const inside = [...body.querySelectorAll<HTMLElement>('*')].every((element) => {
      const box = element.getBoundingClientRect();
      const fortunes = element.closest('[data-wrapped-fortunes]');
      if (fortunes && element !== fortunes) {
        if (box.left >= fortunes.getBoundingClientRect().right) return true;
      }
      return box.width === 0 || box.bottom <= bottom + 1;
    });
    return {
      bar: top('[role="progressbar"]'),
      command: top('.wrapped-stage > div'),
      bottom,
      inside,
    };
  });

/** Va a la pantalla que tiene `heading`. */
const goTo = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  while (!(await page.getByText(heading).count())) await page.keyboard.press('ArrowRight');
  await pause(page);
};

/** Espera a que la pantalla termine de entrar: recién ahí empieza a llenarse su segmento. */
const entered = async (page: Page) => {
  const index = (await activeSegments(page).count()) - 1;
  await expect.poll(async () => (await fills(page))[index]).toBeGreaterThan(0);
};

/**
 * Va a la pantalla que tiene `heading` y la deja en pausa ya entrada. Para los tests que después
 * pasan de un diseño al otro: mientras entra, el número que cuenta guarda el ancho del diseño
 * en el que arrancó.
 */
const goToEntered = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  while (!(await page.getByText(heading).count())) await page.keyboard.press('ArrowRight');
  await entered(page);
  await pause(page);
};

test('/wrapped goes to the wrapped of the year', async ({ page }) => {
  await page.goto('/wrapped');
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();
});

test('a year without wrapped is a 404', async ({ page }) => {
  for (const path of ['/wrapped/2025', '/wrapped/abc', '/wrapped/2026.5']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
});

for (const viewport of [
  // Celulares de pie: el diseño de celular. Los de poco alto pasan a su versión compacta y,
  // debajo del tamaño mínimo del diseño (384x732), se achica entero.
  { width: 390, height: 844 },
  { width: 393, height: 852 },
  { width: 412, height: 915 },
  { width: 414, height: 720 },
  { width: 390, height: 660 },
  { width: 360, height: 640 },
  { width: 360, height: 620 },
  { width: 360, height: 560 },
  { width: 375, height: 548 },
  { width: 320, height: 568 },
  // Ventanas de PCN OS y tablets apaisadas: el diseño grande, antes del completo.
  { width: 909, height: 678 },
  { width: 1005, height: 640 },
  { width: 1024, height: 768 },
  // Más angostas o más bajas que su tamaño mínimo (909x655): el mismo diseño, achicado.
  { width: 880, height: 620 },
  { width: 864, height: 639 },
  { width: 800, height: 600 },
  { width: 700, height: 520 },
  { width: 880, height: 560 },
  { width: 1000, height: 600 },
  // Ventanas más altas que anchas que no son un celular, y tablets de pie.
  { width: 620, height: 640 },
  { width: 640, height: 640 },
  { width: 600, height: 700 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
  // Un celular acostado.
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
  // El diseño completo, y en ventanas más bajas que su mínimo (740 de alto), achicado.
  { width: 1200, height: 760 },
  { width: 1536, height: 730 },
  { width: 1366, height: 650 },
  { width: 1280, height: 640 },
  { width: 1146, height: 640 },
]) {
  test(`every screen fits in ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/wrapped/2026');
    const total = await progress(page).locator('> div').count();
    const frames: { bar: number; command: number; bottom: number }[] = [];
    for (let index = 0; index < total; index++) {
      await expect(activeSegments(page)).toHaveCount(index + 1);
      await pause(page);
      expect(await fits(page), `screen ${index + 1}`).toBe(true);
      const { inside, ...where } = await frame(page);
      expect(inside, `screen ${index + 1}`).toBe(true);
      frames.push(where);
      if (index < total - 1) await page.keyboard.press('ArrowRight');
    }
    // La barra, la fila del comando y el borde de abajo, a la misma altura en todas: una pantalla
    // compacta solo se achica de la fila del comando para abajo.
    for (const where of frames) expect(where).toEqual(frames[0]);
  });
}

test('taps go forward on the right and back on the left, arrows too', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto('/wrapped/2026');
  await expect(activeSegments(page)).toHaveCount(1);

  await page.mouse.click(1000, 400);
  await expect(activeSegments(page)).toHaveCount(2);
  await page.mouse.click(1000, 400);
  await expect(activeSegments(page)).toHaveCount(3);
  await page.mouse.click(100, 400);
  await expect(activeSegments(page)).toHaveCount(2);

  await page.keyboard.press('ArrowRight');
  await expect(activeSegments(page)).toHaveCount(3);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(activeSegments(page)).toHaveCount(1);
  await page.keyboard.press('ArrowLeft');
  await expect(activeSegments(page)).toHaveCount(1);
});

test('the last screen starts over and cerrar(); goes home', async ({ page }) => {
  await page.goto('/wrapped/2026');
  const total = await progress(page).locator('> div').count();
  for (let index = 1; index < total; index++) await page.keyboard.press('ArrowRight');
  await expect(activeSegments(page)).toHaveCount(total);
  await page.getByRole('button', { name: 'verDeNuevo();' }).click();
  await expect(activeSegments(page)).toHaveCount(1);

  await page.getByRole('link', { name: 'cerrar();' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('opened from the title of a wrapped entry of the changelog, cerrar(); goes back to the changelog instead of home, and forward is the wrapped again', async ({
  page,
}) => {
  await page.goto('/changelog');
  // El título de una entrada del wrapped: lleva a /wrapped, que sigue al wrapped del año.
  await page.getByRole('main').locator('h3 a[href="/wrapped"]').first().click();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();

  await page.getByRole('link', { name: 'cerrar();' }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(progress(page)).toBeHidden();
  // Volvió por el historial, no sumó una página: adelante sigue estando el wrapped.
  await page.goForward();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
});

test('with a page of the site before the changelog, two clicks on cerrar(); in the same instant leave the page on the changelog, not one page further back nor at home, and forward is the wrapped again', async ({
  page,
}) => {
  await page.goto('/');
  await page.goto('/changelog');
  await page.getByRole('main').locator('h3 a[href="/wrapped"]').first().click();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();

  // Los dos clics en la misma vuelta de la página: ninguno espera a que el otro termine.
  await page.getByRole('link', { name: 'cerrar();' }).evaluate((link: HTMLElement) => {
    link.click();
    link.click();
  });
  await expect(progress(page)).toBeHidden();
  await expect(page).toHaveURL(/\/changelog$/);
  // Volvió una sola página: adelante está el wrapped. Dos atrás, adelante sería el changelog.
  await page.goForward();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();
});

test('with a page of the site before the changelog, a second click on cerrar(); once the browser went back and before the page is drawn again leaves the page on the changelog, not one page further back nor at home, and forward is the wrapped again', async ({
  page,
}) => {
  await page.goto('/');
  await page.goto('/changelog');
  await page.getByRole('main').locator('h3 a[href="/wrapped"]').first().click();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();

  // El segundo clic llega con currententrychange: la dirección ya es la del changelog y el
  // router todavía no sacó el wrapped de pantalla. Se espera a que ese clic haya ocurrido.
  const secondClickAt = await page.getByRole('link', { name: 'cerrar();' }).evaluate(
    (link: HTMLElement) =>
      new Promise<string>((resolve) => {
        window.navigation.addEventListener(
          'currententrychange',
          () => {
            link.click();
            resolve(location.pathname);
          },
          { once: true },
        );
        link.click();
      }),
  );
  expect(secondClickAt).toBe('/changelog');
  await expect(progress(page)).toBeHidden();
  await expect(page).toHaveURL(/\/changelog$/);
  // Volvió una sola página: adelante está el wrapped. Dos atrás, adelante sería el changelog.
  await page.goForward();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();
});

test('opened from the changelog and with a #fragment added to the address of the wrapped, one click on cerrar(); goes back to the changelog, not to the wrapped without the fragment, and forward is the wrapped again', async ({
  page,
}) => {
  await page.goto('/changelog');
  await page.getByRole('main').locator('h3 a[href="/wrapped"]').first().click();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();
  // Otra entrada del historial, de esta misma página.
  await page.evaluate(() => {
    location.hash = 'detalle';
  });
  await expect(page).toHaveURL(/\/wrapped\/20\d\d#detalle$/);

  await page.getByRole('link', { name: 'cerrar();' }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(progress(page)).toBeHidden();
  await page.goForward();
  await expect(page).toHaveURL(/\/wrapped\/20\d\d$/);
  await expect(progress(page)).toBeVisible();
});

/** Lo que tarda el inicio en los tests de Escape, para que una salida ya pedida siga en camino. */
const HOME_DELAY_MS = 1500;

/**
 * Registra, desde que se la llama, los pedidos con los que la página sale al inicio, y hace que
 * cada uno tarde HOME_DELAY_MS. Una salida es el pedido de datos del router (`GET /?_rsc=…` con
 * la cabecera `rsc`) o la carga entera del documento. Las precargas del link `cerrar();` son el mismo
 * GET con la cabecera `next-router-prefetch`: no cuentan ni se demoran.
 */
const watchSlowExits = async (page: Page) => {
  const exits: string[] = [];
  const isExit = (request: Request) => {
    const url = new URL(request.url());
    if (request.method() !== 'GET' || url.pathname !== '/') return false;
    if (url.origin !== new URL(page.url()).origin) return false;
    const headers = request.headers();
    if (headers['next-router-prefetch']) return false;
    return headers['rsc'] === '1' || request.isNavigationRequest();
  };
  page.on('request', (request) => {
    if (isExit(request)) exits.push(request.url());
  });
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      if (isExit(route.request())) {
        await new Promise((resolve) => setTimeout(resolve, HOME_DELAY_MS));
      }
      // El test pudo terminar mientras el pedido esperaba.
      await route.fallback().catch(() => {});
    },
  );
  return exits;
};

/** Sigue en el wrapped y no pidió el inicio: ni llegó ni está en camino. */
const expectNoExit = async (page: Page, exits: string[]) => {
  // Una vuelta por la página: lo que haya pedido la tecla ya quedó registrado.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(exits).toEqual([]);
  await expect(page).toHaveURL(/\/wrapped\/2026$/);
};

test('the Escape that closes the shortcuts dialog asks for no way home, even a slow one, and the next Escape leaves the full screen wrapped for home', async ({
  page,
}) => {
  await page.goto('/wrapped/2026');
  await expect(activeSegments(page)).toHaveCount(1);
  const exits = await watchSlowExits(page);
  // Con los atajos abiertos, Escape cierra eso y el wrapped sigue.
  await page.keyboard.press('?');
  const shortcuts = page.getByRole('dialog', { name: 'atajos de teclado' });
  await expect(shortcuts).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shortcuts).toBeHidden();
  await expectNoExit(page, exits);
  await expect(progress(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
});

test('on a short phone a screen tightens up, and on a tall one it stays as it is', async ({
  page,
}) => {
  const heroSize = () =>
    page
      .locator('[data-wrapped-body]')
      .getByText(/^\d+$/)
      .first()
      .evaluate((node) => getComputedStyle(node).fontSize);

  await page.setViewportSize({ width: 390, height: 844 });
  await goTo(page, '// opiniones');
  expect(await heroSize()).toBe('72px');

  // Achicado a su alto mínimo, que ya es de los que llevan la versión compacta.
  await page.setViewportSize({ width: 360, height: 620 });
  await expect.poll(heroSize).toBe('44px');
  expect(await fits(page)).toBe(true);

  // El diseño grande no tiene versión compacta: en una ventana baja se achica entero.
  await page.setViewportSize({ width: 1200, height: 620 });
  await expect.poll(heroSize).toBe('168px');
});

test('only a phone held upright gets the design of a phone; the large one has smaller margins until the full one', async ({
  page,
}) => {
  const design = () =>
    page.evaluate(() => {
      const body = document.querySelector('[data-wrapped-body]')!;
      const frame = document.querySelector('[role="progressbar"]')!.parentElement!;
      return {
        columns: getComputedStyle(body.firstElementChild!).flexDirection === 'row' ? 2 : 1,
        margin: getComputedStyle(frame).paddingLeft,
        top: getComputedStyle(frame).paddingTop,
      };
    });

  // Más alta que ancha y de menos de 600 px de ancho: un celular de pie.
  await page.setViewportSize({ width: 599, height: 1000 });
  await goTo(page, '// opiniones');
  expect(await design()).toEqual({ columns: 1, margin: '24px', top: '20px' });

  // Todo lo demás lleva el diseño grande: una ventana igual de alta desde 600 px de ancho,
  // una más ancha que alta por angosta que sea, una tablet de pie.
  for (const viewport of [
    { width: 600, height: 1000 },
    { width: 599, height: 598 },
    { width: 768, height: 1024 },
    { width: 909, height: 760 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(design, { message: `${viewport.width}x${viewport.height}` })
      .toEqual({ columns: 2, margin: '40px', top: '36px' });
    expect(await fits(page)).toBe(true);
  }

  // En una ventana baja el diseño grande deja menos aire alrededor de la pantalla.
  await page.setViewportSize({ width: 1005, height: 680 });
  await expect.poll(design).toEqual({ columns: 2, margin: '40px', top: '16px' });
  expect(await fits(page)).toBe(true);
  expect((await frame(page)).inside).toBe(true);

  // Hasta 1079 px sigue con los márgenes chicos; desde 1080 es el diseño completo.
  await page.setViewportSize({ width: 1079, height: 760 });
  await expect.poll(design).toEqual({ columns: 2, margin: '40px', top: '36px' });
  await page.setViewportSize({ width: 1080, height: 760 });
  await expect.poll(design).toEqual({ columns: 2, margin: '88px', top: '36px' });
  expect(await fits(page)).toBe(true);
});

test('a window under the least size of its design gets it scaled down as a whole, and it still works', async ({
  page,
}) => {
  const canvas = () =>
    page.evaluate(() => {
      const body = document.querySelector('[data-wrapped-body]')!;
      const canvas = document.querySelector<HTMLElement>('.wrapped-canvas')!;
      const box = canvas.getBoundingClientRect();
      return {
        columns: getComputedStyle(body.firstElementChild!).flexDirection === 'row' ? 2 : 1,
        // El ancho con el que se dibuja, lo que ocupa en la ventana y el margen de cada lado.
        drawn: canvas.offsetWidth,
        shown: Math.round(box.width),
        scale: Math.round((box.width / canvas.offsetWidth) * 1000) / 1000,
        centered: Math.abs(box.left - (innerWidth - box.right)) < 1,
        // Nunca queda un hueco debajo del lienzo.
        filled: Math.abs(box.bottom - innerHeight) < 1,
      };
    });
  const at = async (
    width: number,
    height: number,
    expected: { columns: number; drawn: number; shown: number; scale: number },
  ) => {
    await page.setViewportSize({ width, height });
    await expect
      .poll(canvas, { message: `${width}x${height}` })
      .toEqual({ ...expected, centered: true, filled: true });
    expect(await fits(page), `${width}x${height}`).toBe(true);
    expect((await frame(page)).inside, `${width}x${height}`).toBe(true);
  };

  await page.setViewportSize({ width: 864, height: 639 });
  await goTo(page, '// eventos');
  await at(864, 639, { columns: 2, drawn: 909, shown: 864, scale: 0.95 });

  // Los toques y las flechas siguen andando: derecha avanza, izquierda vuelve.
  await pause(page);
  const position = await activeSegments(page).count();
  await page.mouse.click(700, 400);
  await expect(activeSegments(page)).toHaveCount(position + 1);
  await page.mouse.click(100, 400);
  await expect(activeSegments(page)).toHaveCount(position);
  await page.keyboard.press('ArrowRight');
  await expect(activeSegments(page)).toHaveCount(position + 1);
  await page.keyboard.press('ArrowLeft');
  await expect(activeSegments(page)).toHaveCount(position);
  await entered(page);
  await pause(page);

  // El diseño grande antes del completo se dibuja a 909x655 o más. Más chica se achica más,
  // sin piso: manda el ancho o el alto, el que menos lugar deja.
  await at(800, 600, { columns: 2, drawn: 909, shown: 800, scale: 0.88 });
  await at(880, 700, { columns: 2, drawn: 909, shown: 880, scale: 0.968 });
  // Más alta que ancha, pero no un celular: una ventana de PCN OS y una tablet de pie.
  await at(620, 640, { columns: 2, drawn: 909, shown: 620, scale: 0.682 });
  await at(768, 1024, { columns: 2, drawn: 909, shown: 768, scale: 0.845 });
  // Cuando manda el alto el lienzo no llega al diseño completo, y queda centrado.
  await at(844, 390, { columns: 2, drawn: 1079, shown: 642, scale: 0.595 });
  await at(1000, 600, { columns: 2, drawn: 1079, shown: 988, scale: 0.916 });
  // Con lugar para entrar, a tamaño real.
  await at(909, 700, { columns: 2, drawn: 909, shown: 909, scale: 1 });
  await at(1079, 655, { columns: 2, drawn: 1079, shown: 1079, scale: 1 });

  // El diseño completo se dibuja a 740 px de alto o más: en una ventana más baja, achicado.
  await at(1280, 640, { columns: 2, drawn: 1480, shown: 1280, scale: 0.865 });
  await at(1366, 650, { columns: 2, drawn: 1555, shown: 1366, scale: 0.878 });
  await at(1280, 740, { columns: 2, drawn: 1280, shown: 1280, scale: 1 });

  // El diseño de celular se dibuja de 384 a 440 px de ancho y a 732 de alto o más.
  await at(360, 640, { columns: 1, drawn: 412, shown: 360, scale: 0.874 });
  await at(320, 900, { columns: 1, drawn: 384, shown: 320, scale: 0.833 });
  await at(375, 548, { columns: 1, drawn: 440, shown: 329, scale: 0.749 });
  // En una ventana de pie más ancha que eso queda a 440 px, centrado y sin agrandarse.
  await at(520, 800, { columns: 1, drawn: 440, shown: 440, scale: 1 });
  await at(390, 844, { columns: 1, drawn: 390, shown: 390, scale: 1 });
});

test('on a short phone Consejos never shows half a consejo', async ({ page }) => {
  /** Cuántos consejos se ven, y si alguno asoma a medias por el borde de su contenedor. */
  const fortunes = () =>
    page.locator('[data-wrapped-fortunes]').evaluate((list) => {
      const frame = list.getBoundingClientRect();
      const cards = [...list.children].map((card) => card.getBoundingClientRect());
      const shown = cards.filter((card) => card.left < frame.right);
      return {
        total: cards.length,
        shown: shown.length,
        whole: shown.every((card) => card.bottom <= Math.min(frame.bottom, innerHeight) + 1),
      };
    });

  await page.setViewportSize({ width: 390, height: 844 });
  await goTo(page, '// consejos');
  const tall = await fortunes();
  test.skip(tall.total === 0, 'no hay consejos del día para mostrar');
  expect(tall).toEqual({ total: tall.total, shown: tall.total, whole: true });

  for (const viewport of [
    { width: 414, height: 720 },
    { width: 390, height: 660 },
    { width: 360, height: 620 },
  ]) {
    await page.setViewportSize(viewport);
    const short = await fortunes();
    expect(short.whole, `${viewport.width}x${viewport.height}`).toBe(true);
    expect(short.shown, `${viewport.width}x${viewport.height}`).toBeGreaterThanOrEqual(1);
    expect(await fits(page), `${viewport.width}x${viewport.height}`).toBe(true);
  }
});

test('a technology with many moments keeps its squares inside its card on a narrow phone', async ({
  page,
}) => {
  // Con datos de prueba, no los del día: cada fila pasa a llamarse `name` y a tener `count`
  // cuadraditos. Devuelve, por fila, cómo quedó respecto de su tarjeta.
  const rows = (name: string, count: number) =>
    page.locator('[data-wrapped-opinion-row]').evaluateAll(
      (list, [name, count]) =>
        list.map((row) => {
          const [label, squares] = [...row.children] as HTMLElement[];
          label.textContent = name as string;
          while (squares.children.length < (count as number)) {
            squares.append(squares.firstElementChild!.cloneNode(true));
          }
          while (squares.children.length > (count as number)) squares.lastElementChild!.remove();
          const card = row.parentElement!.parentElement!;
          const style = getComputedStyle(card);
          // En un lienzo achicado el margen de la tarjeta mide menos en pantalla.
          const scale = card.getBoundingClientRect().width / card.offsetWidth;
          const inner = {
            left: card.getBoundingClientRect().left + parseFloat(style.paddingLeft) * scale,
            right: card.getBoundingClientRect().right - parseFloat(style.paddingRight) * scale,
          };
          const boxes = [...squares.children].map((square) => square.getBoundingClientRect());
          const text = label.getBoundingClientRect();
          return {
            squares: boxes.length,
            inside: boxes.every(
              (box) => box.left >= inner.left - 1 && box.right <= inner.right + 1,
            ),
            // El nombre, en un solo renglón: no llega a medir dos veces su letra.
            nameOnOneLine: text.height < parseFloat(getComputedStyle(label).fontSize) * 2,
            // En el mismo renglón que el nombre, o debajo de él.
            under: Math.min(...boxes.map((box) => box.top)) >= text.bottom - 1,
            // Contra el borde derecho de la tarjeta.
            toTheRight: Math.abs(Math.max(...boxes.map((box) => box.right)) - inner.right) <= 1,
            squareLines: new Set(boxes.map((box) => Math.round(box.top))).size,
          };
        }),
      [name, count] as const,
    );

  await page.setViewportSize({ width: 360, height: 900 });
  await goTo(page, '// opiniones');
  test.skip((await page.locator('[data-wrapped-opinion-row]').count()) === 0, 'no hay opiniones');

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // Entra en un renglón con el nombre: queda como siempre.
    for (const row of await rows('Codex', 12)) {
      expect(row, `${width}: Codex, 12`).toEqual({
        squares: 12,
        inside: true,
        nameOnOneLine: true,
        under: false,
        toTheRight: true,
        squareLines: 1,
      });
    }
    // No entra al lado del nombre: el nombre entero arriba y los cuadraditos abajo, a la
    // derecha. Si tampoco entran solos en el ancho de la tarjeta, bajan a otro renglón.
    for (const count of [17, 24]) {
      for (const row of await rows('Modelos de Claude', count)) {
        expect(row, `${width}: Modelos de Claude, ${count}`).toMatchObject({
          squares: count,
          inside: true,
          nameOnOneLine: true,
          under: true,
          toTheRight: true,
        });
        expect(row.squareLines, `${width}: ${count}`).toBeLessThanOrEqual(2);
      }
    }
    expect(await fits(page), `${width}`).toBe(true);
  }
});

// Los tamaños justos de cada diseño: su mínimo, los bordes de sus variantes y ventanas más
// chicas, donde se achica entero.
const LEAST_SIZES = [
  // El diseño de celular: de 384 a 440 px de ancho, desde 732 de alto.
  { width: 384, height: 732 },
  { width: 440, height: 732 },
  { width: 390, height: 844 },
  { width: 414, height: 896 },
  // Opiniones con el peor caso deja de ir compacta a los 940 px.
  { width: 384, height: 939 },
  { width: 384, height: 940 },
  // El diseño grande antes del completo: de 909 a 1079 px, desde 655 de alto; `short:` hasta 727.
  { width: 909, height: 655 },
  { width: 1079, height: 655 },
  { width: 960, height: 726 },
  { width: 909, height: 727 },
  { width: 1079, height: 727 },
  // El diseño completo: desde 1080 px de ancho y 740 de alto; `broad:` desde 1200.
  { width: 1080, height: 740 },
  { width: 1199, height: 740 },
  { width: 1200, height: 740 },
  { width: 1920, height: 740 },
  // Achicado: celulares chicos, ventanas de PCN OS, una baja, un celular acostado y notebooks.
  { width: 360, height: 640 },
  { width: 375, height: 548 },
  { width: 620, height: 640 },
  { width: 864, height: 639 },
  { width: 800, height: 545 },
  { width: 1000, height: 600 },
  { width: 844, height: 390 },
  { width: 1280, height: 640 },
  { width: 1366, height: 650 },
];

test('every design fits Consejos with two consejos as long as they get', async ({ page }) => {
  // Los consejos cambian cada día: acá se reemplazan por el peor caso, dos de 200 caracteres
  // (FORTUNE_MAX_LENGTH) en palabras largas, que ocupan todos los renglones que deja la tarjeta.
  const worst = () =>
    page.locator('[data-wrapped-fortunes]').evaluate((list) => {
      const word = 'desbloquearteaprendiendosiempremasymejor'.slice(0, 36);
      const text = `${Array.from({ length: 5 }, () => word).join(' ')} ${word.slice(0, 15)}`;
      const canvas = document.querySelector<HTMLElement>('.wrapped-canvas')!;
      const twoColumns =
        getComputedStyle(document.querySelector('[data-wrapped-body]')!.firstElementChild!)
          .flexDirection === 'row';
      return {
        // Los renglones que deja ver la tarjeta en el diseño grande: cinco, y cuatro desde `broad:`.
        allowed: twoColumns ? (canvas.offsetWidth >= 1200 ? 4 : 5) : null,
        // El ancho más angosto con el que se dibuja el diseño grande: ahí la tarjeta se llena.
        narrowest: twoColumns && canvas.offsetWidth === 909,
        cards: [...list.children].map((card) => {
          const content = card.children[1] as HTMLElement;
          content.textContent = `“${text}”`;
          const style = getComputedStyle(content);
          return {
            length: text.length,
            lines: Math.round(content.clientHeight / parseFloat(style.lineHeight)),
          };
        }),
      };
    });

  await page.setViewportSize({ width: 909, height: 655 });
  await goToEntered(page, '// consejos');
  test.skip((await page.locator('[data-wrapped-fortunes] > *').count()) < 2, 'no hay dos consejos');

  for (const viewport of LEAST_SIZES) {
    const size = `${viewport.width}x${viewport.height}`;
    await page.setViewportSize(viewport);
    const { allowed, narrowest, cards } = await worst();
    for (const card of cards) {
      expect(card.length, size).toBe(200);
      // En el diseño grande ningún consejo pasa de los renglones que deja su tarjeta, y en su
      // ancho más angosto los ocupa todos.
      if (allowed) expect(card.lines, size).toBeLessThanOrEqual(allowed);
      if (narrowest) expect(card.lines, size).toBe(allowed);
    }
    expect(await fits(page), size).toBe(true);
    expect((await frame(page)).inside, size).toBe(true);
  }
});

test('every design fits Opiniones with two tied technologies of 24 moments', async ({ page }) => {
  // Con datos de prueba: la primera tarjeta pasa a tener dos tecnologías empatadas, y todas las
  // filas 24 cuadraditos. `data-compact` queda como lo responde compactBelow para esos datos
  // (wrapped-screens.test.tsx): 940.
  const worst = () =>
    page.locator('[data-wrapped-opinion-row]').evaluateAll((rows) => {
      const fill = (row: Element, name: string) => {
        const [label, squares] = [...row.children];
        label.textContent = name;
        while (squares.children.length < 24) {
          squares.append(squares.firstElementChild!.cloneNode(true));
        }
        while (squares.children.length > 24) squares.lastElementChild!.remove();
      };
      const cards = [...new Set(rows.map((row) => row.parentElement!.parentElement!))];
      cards.forEach((card, index) => {
        const list = card.children[3];
        if (index > 0) {
          for (const row of list.children) fill(row, 'Modelos de Claude');
          return;
        }
        card.children[1].textContent = 'Modelos de Claude y Claude Code';
        card.children[2].textContent = '24 momentos cada una';
        while (list.children.length < 2) list.append(list.firstElementChild!.cloneNode(true));
        fill(list.children[0], 'Modelos de Claude');
        fill(list.children[1], 'Claude Code');
      });
      document.querySelector('[data-compact]')!.setAttribute('data-compact', '940');
      return document.querySelectorAll('[data-wrapped-opinion-row]').length;
    });

  await page.setViewportSize({ width: 909, height: 655 });
  await goToEntered(page, '// opiniones');
  test.skip((await page.locator('[data-wrapped-opinion-row]').count()) === 0, 'no hay opiniones');
  const cards = await page.locator('[data-wrapped-opinion-row]').count();
  expect(await worst()).toBe(cards + 1);

  for (const viewport of LEAST_SIZES) {
    const size = `${viewport.width}x${viewport.height}`;
    await page.setViewportSize(viewport);
    expect(await fits(page), size).toBe(true);
    expect((await frame(page)).inside, size).toBe(true);
  }
});

const body = (page: Page) => page.locator('[data-wrapped-body]');
const command = (page: Page) => page.locator('[data-wrapped-command]');

/** Va a la pantalla que tiene `heading` y la deja recién entrada, lista para mirarla llegar. */
const enter = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  while (!(await page.getByText(heading).count())) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
};

/** Las piezas de la pantalla en el orden del documento, y si cada una ya entró. */
const shownPieces = (page: Page) =>
  body(page).evaluate((root) => {
    const inline = new Set(['span', 'b', 'br', 'a']);
    const graphic = (element: Element) =>
      element.getAttribute('role') === 'img' || ['img', 'svg'].includes(element.localName);
    const leaf = (element: Element) =>
      [...element.childNodes].some((node) => node.nodeType === 3 && !!node.textContent?.trim()) ||
      [...element.children].every((child) => inline.has(child.localName));
    const out: boolean[] = [];
    const walk = (element: Element) => {
      if (graphic(element) || element.localName === 'button' || leaf(element)) {
        if (graphic(element) || element.textContent?.trim()) {
          // Entró si ni ella ni un recuadro que la contiene siguen ocultos.
          let visible = true;
          for (let up: Element | null = element; up && up !== root; up = up.parentElement) {
            if (getComputedStyle(up).opacity === '0') visible = false;
          }
          out.push(visible);
        }
        return;
      }
      for (const child of element.children) walk(child);
    };
    walk(root);
    return out;
  });

/** Lee varias veces el número principal de Conversaciones (de los archivos: nunca es cero). */
const watchCount = async (page: Page) => {
  await enter(page, '// conversaciones');
  const number = body(page).getByText(/^\d+$/).first();
  const seen: number[] = [];
  for (let sample = 0; sample < 60; sample++) {
    if ((await number.evaluate((node) => getComputedStyle(node).opacity)) !== '0') {
      seen.push(Number(await number.textContent()));
    }
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(1500);
  return { seen, final: Number(await number.textContent()) };
};

const expectCounting = ({ seen, final }: { seen: number[]; final: number }) => {
  expect(final).toBeGreaterThan(100);
  // Se lo vio en valores intermedios, creciendo: no clavado en cero ni directo en el final.
  expect(seen.filter((value) => value > 0 && value < final).length).toBeGreaterThan(1);
  expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  expect(seen.at(-1)).toBe(final);
};

test('with motion allowed the command types itself and the note comes after it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/wrapped/2026');
  while (!(await page.getByText('// temas').count())) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('// temas')).toHaveCount(0);

  // Cada frame se anota en la página misma, desde que entra la pantalla: leerlo desde el test, de
  // a una llamada, en una máquina cargada puede tardar más de lo que dura la pantalla, y para
  // entonces la historia ya siguió.
  await page.evaluate(() => {
    type Frame = { text: string; cursor: string; note: string | null };
    const command = 'wrapped --temas';
    (window as unknown as { wrappedFrames: Promise<Frame[]> }).wrappedFrames = new Promise(
      (resolve) => {
        const out: Frame[] = [];
        const tick = () => {
          // The screen that is mounted, not the whole body: the RSC payload of the page (a
          // <script>) carries every screen's text, '// temas' included, from the start.
          const screen = document.querySelector('[data-wrapped-body]')?.textContent ?? '';
          if (!screen.includes('// temas')) {
            requestAnimationFrame(tick);
            return;
          }
          const text = document.querySelector('[data-wrapped-command]')?.textContent ?? '';
          const cursor = document.querySelector('[data-wrapped-cursor]')?.textContent ?? '';
          const noteNode = document.querySelector('[data-wrapped-note]');
          const note = noteNode && getComputedStyle(noteNode).opacity;
          out.push({ text, cursor, note });
          // Hasta que el comando está escrito, sin cursor y con la nota adentro, o se fue.
          const done = text === command && cursor === '' && (note === null || note === '1');
          if (done || !command.startsWith(text)) resolve(out);
          else requestAnimationFrame(tick);
        };
        tick();
      },
    );
  });
  await page.keyboard.press('ArrowRight');
  const frames = await page.evaluate(
    () =>
      (
        window as unknown as {
          wrappedFrames: Promise<{ text: string; cursor: string; note: string | null }[]>;
        }
      ).wrappedFrames,
  );

  const typing = frames.filter((frame) => frame.text !== 'wrapped --temas');
  // Letra por letra: cada lectura es el comienzo del comando, y va creciendo.
  for (const { text } of frames) expect('wrapped --temas'.startsWith(text)).toBe(true);
  expect(new Set(frames.map((frame) => frame.text)).size).toBeGreaterThan(2);
  expect(frames[0].text.length).toBeLessThan('wrapped --temas'.length);
  const lengths = frames.map((frame) => frame.text.length);
  expect([...lengths].sort((a, b) => a - b)).toEqual(lengths);
  // Mientras escribe, el cursor está y la nota (si los datos del año la piden) espera.
  for (const frame of typing) expect(frame.cursor).toBe('▌');
  for (const frame of frames.filter(({ cursor }) => cursor !== '')) {
    if (frame.note !== null) expect(frame.note).toBe('0');
  }

  // Termina de escribir: el cursor se va y la nota entra después del comando.
  expect(frames.at(-1)).toMatchObject({ text: 'wrapped --temas', cursor: '' });
  expect([null, '1']).toContain(frames.at(-1)!.note);
});

test('with motion allowed the pieces come in one by one, in reading order', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enter(page, '// conversaciones');

  const seen: boolean[][] = [];
  for (let sample = 0; sample < 40; sample++) {
    seen.push(await shownPieces(page));
    await page.waitForTimeout(60);
  }
  expect(seen[0].length).toBeGreaterThan(10);
  expect(seen[0].some(Boolean)).toBe(false);
  for (const shown of seen) {
    // Lo que ya entró es todo hasta un punto de la página: nunca una pieza de más abajo antes.
    const firstHidden = shown.indexOf(false);
    expect(firstHidden === -1 || shown.slice(firstHidden).every((piece) => !piece)).toBe(true);
  }
  expect(new Set(seen.map((shown) => shown.filter(Boolean).length)).size).toBeGreaterThan(5);
  await expect.poll(async () => (await shownPieces(page)).every(Boolean)).toBe(true);
});

test('with motion allowed the stances of Opiniones come in at their turn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enter(page, '// opiniones');

  /** De cada texto con `label` (el conteo bajo la barra y la leyenda), si ya se ve. */
  const stances = () =>
    body(page).evaluate((root) => {
      const out: boolean[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent?.trim() ?? '';
        if (!['a favor', 'dividido', 'en contra'].includes(text)) continue;
        let visible = true;
        for (let up = walker.currentNode.parentElement; up && up !== root; up = up.parentElement) {
          if (getComputedStyle(up).opacity === '0') visible = false;
        }
        out.push(visible);
      }
      return out;
    });
  const bar = body(page).getByRole('img').first();
  const clip = () => bar.evaluate((node) => (node as HTMLElement).style.clipPath);

  // Lecturas seguidas mientras entra: las piezas, los textos de las posturas y el recorte de la barra.
  const seen: { pieces: boolean[]; labels: boolean[]; clip: string }[] = [];
  for (let sample = 0; sample < 60; sample++) {
    seen.push({ pieces: await shownPieces(page), labels: await stances(), clip: await clip() });
    await page.waitForTimeout(30);
  }

  // Recién entrada no hay nada escrito: ni los conteos bajo la barra ni la leyenda del final.
  expect(seen[0].labels).toHaveLength(6);
  expect(seen[0].labels.some(Boolean)).toBe(false);
  expect(seen[0].pieces.some(Boolean)).toBe(false);
  for (const { pieces, labels } of seen) {
    // En orden de lectura: los conteos antes que la leyenda, y nunca una pieza de más abajo antes.
    const firstHidden = pieces.indexOf(false);
    expect(firstHidden === -1 || pieces.slice(firstHidden).every((piece) => !piece)).toBe(true);
    const hiddenLabel = labels.indexOf(false);
    expect(hiddenLabel === -1 || labels.slice(hiddenLabel).every((label) => !label)).toBe(true);
  }
  // Los textos no llegan todos juntos: los conteos entran antes que la leyenda.
  expect(seen.some(({ labels }) => labels.some(Boolean) && !labels.every(Boolean))).toBe(true);
  expect(new Set(seen.map(({ pieces }) => pieces.filter(Boolean).length)).size).toBeGreaterThan(5);
  // La barra de colores se descubre de arriba hacia abajo, como los demás gráficos.
  expect(seen.some((sample) => /^inset\(/.test(sample.clip))).toBe(true);

  await expect.poll(async () => (await stances()).every(Boolean)).toBe(true);
  await expect.poll(async () => (await shownPieces(page)).every(Boolean)).toBe(true);
  await expect.poll(clip).toBe('');
});

test('with motion allowed the main number counts up and the chart is unveiled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expectCounting(await watchCount(page));

  // El gráfico se descubre de arriba hacia abajo y, al terminar, no queda recortado.
  await enter(page, '// conversaciones');
  const chart = body(page).getByRole('img').first();
  const clip = () => chart.evaluate((node) => (node as HTMLElement).style.clipPath);
  // Lecturas seguidas: el barrido dura 650 ms.
  await expect.poll(clip, { intervals: [30] }).toMatch(/^inset\(/);
  await expect.poll(clip, { intervals: [30] }).toBe('');
});

test('with reduced motion everything is there at once, and the number still counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, '// temas');
  expect(await command(page).textContent()).toBe('wrapped --temas');
  expect(await page.locator('[data-wrapped-cursor]').textContent()).toBe('');
  // Si la pantalla tiene nota de fecha, ya está a la vista.
  const note = page.locator('[data-wrapped-note]');
  if (await note.count()) await expect(note).toHaveCSS('opacity', '1');
  expect((await shownPieces(page)).every(Boolean)).toBe(true);

  expectCounting(await watchCount(page));
  expect((await shownPieces(page)).every(Boolean)).toBe(true);
});

test('the time of the screen starts after the entrance, then the story moves on by itself', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/wrapped/2026');
  await expect(activeSegments(page)).toHaveCount(1);

  // Mientras la pantalla entra, su segmento no avanza.
  expect((await shownPieces(page)).every(Boolean)).toBe(false);
  expect((await fills(page))[0]).toBe(0);
  await expect.poll(async () => (await shownPieces(page)).every(Boolean)).toBe(true);
  expect((await fills(page))[0]).toBeLessThan(0.1);

  // Después se va llenando; los que siguen están vacíos.
  await expect.poll(async () => (await fills(page))[0]).toBeGreaterThan(0.05);
  const later = await fills(page);
  expect(later[0]).toBeLessThan(1);
  expect(later.slice(1).every((fill) => fill === 0)).toBe(true);

  await pause(page);
  const paused = (await fills(page))[0];
  await page.waitForTimeout(1200);
  expect((await fills(page))[0]).toBeCloseTo(paused, 2);
  await expect(activeSegments(page)).toHaveCount(1);

  await pause(page);
  await expect(activeSegments(page)).toHaveCount(2, { timeout: 12_000 });
  // El anterior queda lleno, y la pantalla nueva arranca de cero.
  const next = await fills(page);
  expect(next[0]).toBe(1);
  expect(next[1]).toBeLessThan(0.3);
});

test('the pause stops the entrance too', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enter(page, '// conversaciones');
  await page.waitForTimeout(200);
  await pause(page);
  const typed = await command(page).textContent();
  const shown = await shownPieces(page);
  expect(typed!.length).toBeLessThan('wrapped --conversaciones'.length);
  expect(shown.every(Boolean)).toBe(false);

  await page.waitForTimeout(1500);
  expect(await command(page).textContent()).toBe(typed);
  expect(await shownPieces(page)).toEqual(shown);

  await pause(page);
  await expect(command(page)).toHaveText('wrapped --conversaciones');
  await expect.poll(async () => (await shownPieces(page)).every(Boolean)).toBe(true);
});

test('holding the pointer down pauses and letting go does not turn the page', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto('/wrapped/2026');
  await page.mouse.move(1000, 400);
  await page.mouse.down();
  const held = (await fills(page))[0];
  await page.waitForTimeout(1200);
  expect((await fills(page))[0]).toBeCloseTo(held, 2);
  await page.mouse.up();
  await expect(activeSegments(page)).toHaveCount(1);
  await expect.poll(async () => (await fills(page))[0]).toBeGreaterThan(held);
});

test('the last screen fills up and stays: it neither starts over nor leaves', async ({ page }) => {
  await page.goto('/wrapped/2026');
  const total = await progress(page).locator('> div').count();
  for (let index = 1; index < total; index++) await page.keyboard.press('ArrowRight');
  await expect(activeSegments(page)).toHaveCount(total);

  await expect.poll(async () => (await fills(page)).at(-1), { timeout: 15_000 }).toBe(1);
  await page.waitForTimeout(1500);
  expect(await fills(page)).toEqual(Array(total).fill(1));
  await expect(activeSegments(page)).toHaveCount(total);
  await expect(page.getByRole('button', { name: 'verDeNuevo();' })).toBeVisible();
  await expect(page).toHaveURL(/\/wrapped\/2026$/);
});

// --- Las imágenes para redes: solo las ve y las baja un admin ---

const exportIcon = (page: Page) => page.getByRole('button', { name: 'Descargar', exact: true });
const exportMenu = (page: Page) => page.getByRole('menu');
/** Las filas que bajan la imagen (las del video están en wrapped-video.spec.ts). */
const imageRows = (page: Page) =>
  exportMenu(page).getByRole('group', { name: '// imagen' }).getByRole('menuitem');

/** El ancho y el alto de un PNG, leídos de su cabecera. */
const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

test.describe('as an admin', () => {
  test.use({ storageState: storageStatePath('admin') });

  test('the export menu opens next to cerrar(); without moving the story, and pauses it', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/wrapped/2026');
    await page.keyboard.press('ArrowRight');
    await expect(activeSegments(page)).toHaveCount(2);

    // A la izquierda de cerrar();, en la misma fila.
    const icon = await exportIcon(page).boundingBox();
    const home = await page.getByRole('link', { name: 'cerrar();' }).boundingBox();
    expect(icon!.x + icon!.width).toBeLessThanOrEqual(home!.x);
    expect(Math.abs(icon!.y + icon!.height / 2 - (home!.y + home!.height / 2))).toBeLessThanOrEqual(
      1,
    );

    await exportIcon(page).click();
    await expect(exportMenu(page)).toBeVisible();
    await expect(exportMenu(page).getByText('$ wrapped --export')).toBeVisible();
    await expect(imageRows(page)).toHaveText(['post1080×1350', 'story1080×1920']);
    // Debajo del ícono y alineado a su derecha.
    const menu = await exportMenu(page).boundingBox();
    expect(menu!.y).toBeGreaterThanOrEqual(icon!.y + icon!.height);
    expect(Math.abs(menu!.x + menu!.width - (icon!.x + icon!.width))).toBeLessThan(2);

    // Abierto, la historia está en pausa: la barra no se mueve.
    const before = await fills(page);
    await page.waitForTimeout(1200);
    expect(await fills(page)).toEqual(before);

    // Tocar el menú no cambia de pantalla; Escape y tocar afuera lo cierran sin cambiarla.
    await exportMenu(page).getByText('$ wrapped --export').click();
    await expect(exportMenu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(exportMenu(page)).toBeHidden();
    await exportIcon(page).click();
    await page.mouse.click(600, 500);
    await expect(exportMenu(page)).toBeHidden();
    await expect(activeSegments(page)).toHaveCount(2);

    // Cerrado, la historia sigue.
    await expect.poll(async () => (await fills(page))[1], { timeout: 8000 }).toBeGreaterThan(0);
  });

  test('the Escape that closes the export menu asks for no way home, even a slow one, and the next Escape leaves for home', async ({
    page,
  }) => {
    await page.goto('/wrapped/2026');
    const exits = await watchSlowExits(page);
    await exportIcon(page).click();
    await expect(exportMenu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(exportMenu(page)).toBeHidden();
    await expectNoExit(page, exits);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/$/);
  });

  for (const [format, height] of [
    ['post', 1350],
    ['story', 1920],
  ] as const) {
    test(`downloads the screen being shown as a ${format} of 1080×${height}`, async ({ page }) => {
      await goTo(page, '// opiniones');
      const position = await activeSegments(page).count();
      await exportIcon(page).click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        imageRows(page).filter({ hasText: format }).click(),
      ]);
      const number = String(position).padStart(2, '0');
      expect(download.suggestedFilename()).toBe(`wrapped-2026-${number}-opiniones-${format}.png`);
      const png = await readFile(await download.path());
      expect(pngSize(png)).toEqual({ width: 1080, height });
      await expect(exportMenu(page)).toBeHidden();
    });
  }

  test('in a small landscape window the export menu opens in place and downloads', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 864, height: 639 });
    await goTo(page, '// opiniones');
    const position = await activeSegments(page).count();
    await exportIcon(page).click();
    await expect(exportMenu(page)).toBeVisible();
    // Debajo del ícono, alineado a su derecha y dentro de la ventana.
    const icon = await exportIcon(page).boundingBox();
    const menu = await exportMenu(page).boundingBox();
    expect(menu!.y).toBeGreaterThanOrEqual(icon!.y + icon!.height);
    expect(Math.abs(menu!.x + menu!.width - (icon!.x + icon!.width))).toBeLessThan(2);
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(864);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      imageRows(page).filter({ hasText: 'post' }).click(),
    ]);
    const number = String(position).padStart(2, '0');
    expect(download.suggestedFilename()).toBe(`wrapped-2026-${number}-opiniones-post.png`);
    expect(pngSize(await readFile(await download.path()))).toEqual({ width: 1080, height: 1350 });
    await expect(exportMenu(page)).toBeHidden();
    await expect(activeSegments(page)).toHaveCount(position);
  });

  test('every screen of the year comes out in both formats, and nothing else does', async ({
    page,
  }) => {
    test.slow();
    await page.goto('/wrapped/2026');
    const screens = await progress(page).locator('> *').count();
    for (let position = 1; position <= screens; position++) {
      for (const [format, height] of [
        ['post', 1350],
        ['story', 1920],
      ] as const) {
        const response = await page.request.get(`/wrapped/2026/export/${position}/${format}`);
        expect(response.status(), `${position} ${format}`).toBe(200);
        expect(response.headers()['content-type']).toBe('image/png');
        // Ninguna pantalla queda cortada en su imagen.
        expect(response.headers()['x-wrapped-fit'], `${position} ${format}`).toMatch(/; whole$/);
        expect(pngSize(await response.body())).toEqual({ width: 1080, height });
      }
    }
    for (const path of [
      `/wrapped/2026/export/${screens + 1}/post`,
      '/wrapped/2026/export/0/post',
      '/wrapped/2026/export/1/banner',
      '/wrapped/2025/export/1/post',
      '/wrapped/abc/export/1/post',
    ]) {
      expect((await page.request.get(path)).status(), path).toBe(404);
    }
  });
});

test.describe('as an admin, the fit of the images', () => {
  test.use({ storageState: storageStatePath('admin') });

  test('the post of Opiniones keeps its three cards', async ({ page }) => {
    await goTo(page, '// opiniones');
    const position = await activeSegments(page).count();
    const cards = ['las más discutidas', 'la mejor recibida', 'la que más dividió'];
    for (const card of cards) await expect(page.getByText(card)).toBeVisible();
    const response = await page.request.get(`/wrapped/2026/export/${position}/post`);
    // Nada perdido: antes de quitar una tarjeta se achica la letra.
    expect(response.headers()['x-wrapped-fit']).toMatch(/; lost=0; whole$/);
  });
});

test.describe('as a member who is not an admin', () => {
  test.use({ storageState: storageStatePath('member') });

  test('there is no export icon and the images are a 404', async ({ page }) => {
    await page.goto('/wrapped/2026');
    await expect(page.getByRole('link', { name: 'cerrar();' })).toBeVisible();
    await expect(exportIcon(page)).toHaveCount(0);
    await expect(page.locator('[data-wrapped-export]')).toHaveCount(0);
    for (const format of ['post', 'story']) {
      expect((await page.request.get(`/wrapped/2026/export/1/${format}`)).status()).toBe(404);
    }
  });
});

test.describe('without a session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('there is no export icon and the images are a 404', async ({ page }) => {
    await page.goto('/wrapped/2026');
    await expect(page.getByRole('link', { name: 'cerrar();' })).toBeVisible();
    await expect(exportIcon(page)).toHaveCount(0);
    for (const format of ['post', 'story']) {
      expect((await page.request.get(`/wrapped/2026/export/1/${format}`)).status()).toBe(404);
    }
  });
});

test.describe('inside a window of PCN OS', () => {
  test.use({ osMode: 'full' });

  const osWindow = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
  const inWindow = (page: Page, name: string) => osWindow(page, name).frameLocator('iframe');

  /** Cómo quedó el wrapped dentro de la ventana, medido en la página de la ventana. */
  const layout = (page: Page, name: string) =>
    inWindow(page, name)
      .locator('.wrapped-canvas')
      .evaluate((canvas: HTMLElement) => {
        const body = document.querySelector('[data-wrapped-body]')!;
        const frame = document.querySelector('[role="progressbar"]')!.parentElement!;
        const room = body.getBoundingClientRect();
        const boxes = [...body.querySelectorAll<HTMLElement>('*')]
          .map((element) => element.getBoundingClientRect())
          .filter((box) => box.width > 0 && box.height > 0);
        const top = Math.min(...boxes.map((box) => box.top));
        const bottom = Math.max(...boxes.map((box) => box.bottom));
        const right = Math.max(...boxes.map((box) => box.right));
        return {
          window: { width: innerWidth, height: innerHeight },
          columns: getComputedStyle(body.firstElementChild!).flexDirection === 'row' ? 2 : 1,
          scale: canvas.getBoundingClientRect().width / canvas.offsetWidth,
          // El marco llega hasta el borde de abajo de la ventana: no queda un hueco debajo.
          gap: Math.round(innerHeight - frame.getBoundingClientRect().bottom),
          fits: bottom <= innerHeight + 1 && right <= innerWidth + 1 && bottom <= room.bottom + 1,
          // Cuánto más aire hay arriba del contenido que abajo: cero es centrado.
          offCenter: Math.round(top - room.top - (room.bottom - bottom)),
        };
      });

  /** El diseño grande, entero y centrado en vertical, en una ventana más chica que su mínimo. */
  const expectLargeDesignFitted = async (page: Page, name: string) => {
    const now = await layout(page, name);
    expect(now).toMatchObject({ columns: 2, gap: 0, fits: true });
    expect(now.scale).toBeLessThan(1);
    expect(Math.abs(now.offCenter)).toBeLessThanOrEqual(2);
    return now;
  };

  /** Arrastra la ventana por su barra de título hasta `x`, contra un borde de la pantalla. */
  const dragTo = async (page: Page, name: string, x: number) => {
    const box = (await osWindow(page, name).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(x, 300, { steps: 12 });
    await page.mouse.up();
  };

  /** Cambia el tamaño de la ventana desde su esquina de abajo a la derecha: su página queda de `width` x `height`. */
  const resizeTo = async (page: Page, name: string, width: number, height: number) => {
    const box = (await osWindow(page, name).boundingBox())!;
    // El tamaño de ahora, medido en la página de la ventana, que es donde se comprueba al final:
    // la caja del iframe en la pantalla llegó a medir un píxel distinto (quedó de 621x641).
    const inner = (await layout(page, name)).window;
    const corner = { x: box.x + box.width - 3, y: box.y + box.height - 3 };
    await page.mouse.move(corner.x, corner.y);
    await page.mouse.down();
    await page.mouse.move(corner.x + width - inner.width, corner.y + height - inner.height, {
      steps: 12,
    });
    await page.mouse.up();
    await expect.poll(async () => (await layout(page, name)).window).toEqual({ width, height });
  };

  /** Abre el wrapped en ~/inicio y lo deja en pausa, para medir siempre la misma pantalla. */
  const openInHome = async (page: Page) => {
    await page.setViewportSize({ width: 1470, height: 768 });
    await page.goto('/');
    await expect(osWindow(page, 'Inicio')).toBeVisible();
    // Desde la cinta de ~/inicio, que está todo el año.
    const window = inWindow(page, 'Inicio');
    await expect(window.locator('html[data-app-ready]')).toBeAttached({ timeout: 30_000 });
    await window.getByRole('link', { name: /^Wrapped \d{4}/ }).click();
    await expect(window.getByRole('progressbar')).toBeVisible({ timeout: 30_000 });
    await window.locator('body').press(' ');
  };

  test('the large design fits the window and is centered, by default and snapped to a half', async ({
    page,
  }) => {
    await openInHome(page);

    // La ventana por defecto es más baja que el diseño grande: va achicado, y entra.
    const byDefault = await expectLargeDesignFitted(page, 'Inicio');

    // Pegada a media pantalla, con ~/feed al lado: más angosta, más achicada.
    await dragTo(page, 'Feed', 1468);
    await dragTo(page, 'Inicio', 1);
    await expect
      .poll(async () => (await osWindow(page, 'Inicio').boundingBox())!.width)
      .toBeLessThan(760);
    await expect
      .poll(async () => (await layout(page, 'Inicio')).scale)
      .toBeLessThan(byDefault.scale - 0.1);
    await expectLargeDesignFitted(page, 'Inicio');
  });

  test('a window taller than wide that is not a phone gets the large design too', async ({
    page,
  }) => {
    await openInHome(page);
    // La ventana de ~/inicio a 620x640: más alta que ancha, pero de 600 px de ancho o más.
    await resizeTo(page, 'Inicio', 620, 640);
    const fitted = await expectLargeDesignFitted(page, 'Inicio');
    // El diseño grande a 909 px de ancho, achicado al ancho de la ventana.
    expect(Math.round(fitted.scale * 1000)).toBe(Math.round((620 / 909) * 1000));
  });

  test('a window opened from the dock gets the large design, fitted and centered', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1470, height: 768 });
    await page.goto('/');
    await expect(osWindow(page, 'Inicio')).toBeVisible();
    await expect(inWindow(page, 'Inicio').locator('html[data-app-ready]')).toBeAttached({
      timeout: 30_000,
    });
    await page
      .getByRole('navigation', { name: 'Dock' })
      .getByRole('button', { name: 'Programas', exact: true })
      .click();
    const launcher = page.getByRole('dialog', { name: 'Todos los programas' });
    await launcher.getByRole('button', { name: 'Wrapped', exact: true }).click();
    await expect(osWindow(page, 'Wrapped')).toBeVisible();
    const window = inWindow(page, 'Wrapped');
    await expect(window.getByRole('progressbar')).toBeVisible({ timeout: 30_000 });
    // En pausa. La tecla va directo a la página de la ventana: el foco quedó en el escritorio.
    await window.locator('body').dispatchEvent('keydown', { key: ' ' });

    await expectLargeDesignFitted(page, 'Wrapped');
    // Y a 620x640, como la de ~/inicio.
    await resizeTo(page, 'Wrapped', 620, 640);
    await expectLargeDesignFitted(page, 'Wrapped');
  });

  const dock = (page: Page) => page.getByRole('navigation', { name: 'Dock' });

  /** Abre el changelog en su ventana y, desde el título de una entrada, entra al wrapped. */
  const openFromChangelog = async (page: Page) => {
    await page.setViewportSize({ width: 1470, height: 768 });
    await page.goto('/');
    await expect(osWindow(page, 'Inicio')).toBeVisible();
    await dock(page).getByRole('button', { name: 'Changelog', exact: true }).click();
    await expect(osWindow(page, 'Changelog')).toBeVisible();
    const window = inWindow(page, 'Changelog');
    await expect(window.locator('html[data-app-ready]')).toBeAttached({ timeout: 30_000 });
    await window.getByRole('main').locator('h3 a[href="/wrapped"]').first().click();
    await expect(window.getByRole('progressbar')).toBeVisible({ timeout: 30_000 });
    return window;
  };

  /** Trae al frente una ventana abierta, desde el dock: las otras dejan de taparla. */
  const toFront = async (page: Page, name: string) => {
    await dock(page).getByRole('button', { name, exact: true }).click();
    await expect(osWindow(page, name)).toHaveAttribute('data-focused', 'true');
  };

  /** La ruta de la página que muestra la ventana. */
  const pathOf = (page: Page, name: string) =>
    inWindow(page, name)
      .locator('html')
      .evaluate(() => location.pathname);

  test('opened from the title of a wrapped entry of the changelog in its window, cerrar(); leaves that window on the changelog again', async ({
    page,
  }) => {
    const window = await openFromChangelog(page);
    await window.getByRole('link', { name: 'cerrar();' }).click();
    await expect(window.getByRole('progressbar')).toBeHidden();
    await expect.poll(() => pathOf(page, 'Changelog')).toBe('/changelog');
    await expect(osWindow(page, 'Changelog')).toBeVisible();
  });

  test('with a #fragment added to the address of the wrapped inside the window, one click on cerrar(); leaves that window on the changelog, not on the wrapped without the fragment', async ({
    page,
  }) => {
    const window = await openFromChangelog(page);
    // Otra entrada del historial de la ventana, de esta misma página.
    await window.locator('html').evaluate(() => {
      location.hash = 'detalle';
    });
    await expect.poll(() => window.locator('html').evaluate(() => location.hash)).toBe('#detalle');

    await window.getByRole('link', { name: 'cerrar();' }).click();
    await expect(window.getByRole('progressbar')).toBeHidden();
    await expect.poll(() => pathOf(page, 'Changelog')).toBe('/changelog');
  });

  test('with another window that went to another page after the wrapped was opened, cerrar(); takes its own window back to the changelog and the other one stays where it was', async ({
    page,
  }) => {
    const window = await openFromChangelog(page);
    // Otra ventana navega después: es lo último que se movió en el historial de la pestaña.
    const home = inWindow(page, 'Inicio');
    await toFront(page, 'Inicio');
    await expect(home.locator('html[data-app-ready]')).toBeAttached({ timeout: 30_000 });
    await home.getByRole('link', { name: /^Wrapped \d{4}/ }).click();
    await expect(home.getByRole('progressbar')).toBeVisible({ timeout: 30_000 });
    const homePath = await pathOf(page, 'Inicio');
    expect(homePath).toMatch(/^\/wrapped\/20\d\d$/);

    await toFront(page, 'Changelog');
    await window.getByRole('link', { name: 'cerrar();' }).click();
    await expect(window.getByRole('progressbar')).toBeHidden();
    await expect.poll(() => pathOf(page, 'Changelog')).toBe('/changelog');
    // La otra sigue en su página.
    await expect(home.getByRole('progressbar')).toBeVisible();
    expect(await pathOf(page, 'Inicio')).toBe(homePath);
  });

  test('Escape neither closes the window nor leaves the wrapped', async ({ page }) => {
    await openInHome(page);
    const window = inWindow(page, 'Inicio');
    await window.locator('body').press('Escape');
    // Sigue ahí y responde: la flecha pasa a la pantalla siguiente.
    await window.locator('body').press('ArrowRight');
    await expect(window.getByRole('progressbar').locator('[data-active]')).toHaveCount(2);
    await expect(osWindow(page, 'Inicio')).toBeVisible();
  });
});
