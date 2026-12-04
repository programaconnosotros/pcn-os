import type { Page } from '@playwright/test';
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

/** Va a la pantalla que tiene `heading`. */
const goTo = async (page: Page, heading: string) => {
  await page.goto('/wrapped/2026');
  while (!(await page.getByText(heading).count())) await page.keyboard.press('ArrowRight');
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
  // Celulares de poco alto: las pantallas que no entran pasan a su versión compacta.
  { width: 360, height: 620 },
  { width: 390, height: 660 },
  { width: 414, height: 720 },
  { width: 390, height: 844 },
  { width: 1200, height: 760 },
]) {
  test(`every screen fits in ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/wrapped/2026');
    const total = await progress(page).locator('> div').count();
    for (let index = 0; index < total; index++) {
      await expect(activeSegments(page)).toHaveCount(index + 1);
      await pause(page);
      expect(await fits(page), `screen ${index + 1}`).toBe(true);
      if (index < total - 1) await page.keyboard.press('ArrowRight');
    }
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

test('the last screen starts over and cd ~ goes home', async ({ page }) => {
  await page.goto('/wrapped/2026');
  const total = await progress(page).locator('> div').count();
  for (let index = 1; index < total; index++) await page.keyboard.press('ArrowRight');
  await expect(activeSegments(page)).toHaveCount(total);
  await page.getByRole('button', { name: 'verDeNuevo();' }).click();
  await expect(activeSegments(page)).toHaveCount(1);

  await page.getByRole('link', { name: 'cd ~' }).click();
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

  await page.setViewportSize({ width: 360, height: 620 });
  await expect.poll(heroSize).toBe('44px');
  expect(await fits(page)).toBe(true);

  // De `lg` para arriba el alto no cambia nada.
  await page.setViewportSize({ width: 1200, height: 620 });
  await expect.poll(heroSize).toBe('168px');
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
  await enter(page, '// temas');
  const note = page.locator('[data-wrapped-note]');

  const typed: string[] = [];
  for (let sample = 0; sample < 8; sample++) {
    typed.push((await command(page).textContent()) ?? '');
    await page.waitForTimeout(40);
  }
  // Letra por letra: cada lectura es el comienzo del comando, y va creciendo.
  for (const text of typed) expect('wrapped --temas'.startsWith(text)).toBe(true);
  expect(new Set(typed).size).toBeGreaterThan(2);
  expect(typed[0].length).toBeLessThan('wrapped --temas'.length);
  if (typed.at(-1) !== 'wrapped --temas') {
    await expect(page.locator('[data-wrapped-cursor]')).toHaveText('▌');
    await expect(note).toHaveCSS('opacity', '0');
  }

  await expect(command(page)).toHaveText('wrapped --temas');
  await expect(page.locator('[data-wrapped-cursor]')).toHaveText('');
  await expect(note).toHaveCSS('opacity', '1');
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
  await expect(page.locator('[data-wrapped-note]')).toHaveCSS('opacity', '1');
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
  await page.waitForTimeout(500);
  expect((await fills(page))[0]).toBeGreaterThan(held);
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
