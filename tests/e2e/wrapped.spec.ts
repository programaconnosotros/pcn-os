import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

// El wrapped del año (/wrapped/[year]): una historia de pantallas que avanza sola y también se
// recorre con clicks o flechas. Solo lee: no hace falta crear datos.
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
      return box.width === 0 || (box.bottom <= innerHeight + 1 && box.right <= innerWidth + 1);
    });
  });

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

const animationNames = (page: Page) =>
  page.evaluate(() => {
    const name = (selector: string) => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element).animationName : null;
    };
    return {
      enter: name('.wrapped-enter'),
      sweepX: name('.wrapped-sweep-x'),
      sweepY: name('.wrapped-sweep-y'),
    };
  });

// Recorre las pantallas hasta haber visto un barrido de cada eje y devuelve lo que declaran.
const walkSweeps = async (page: Page) => {
  const total = await progress(page).locator('> div').count();
  const seen = { enter: null, sweepX: null, sweepY: null } as Record<string, string | null>;
  for (let index = 0; index < total; index++) {
    const names = await animationNames(page);
    for (const key of Object.keys(seen)) seen[key] ??= names[key as keyof typeof names];
    if (index < total - 1) await page.keyboard.press('ArrowRight');
  }
  return seen;
};

/**
 * Entra a la primera pantalla con un número principal y lo lee varias veces mientras cuenta.
 * Devuelve lo que se vio en pantalla y el valor final (el que tienen los lectores de pantalla).
 */
const watchCount = async (page: Page) => {
  await page.goto('/wrapped/2026');
  // Conversaciones: su número es de los archivos del repo, nunca cero.
  while (!(await page.getByText('// conversaciones').isVisible())) {
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  const shown = page.locator('.wrapped-screen [data-wrapped-count]').first();
  const seen: number[] = [];
  for (let sample = 0; sample < 12; sample++) {
    seen.push(Number(await shown.textContent()));
    await page.waitForTimeout(40);
  }
  const final = Number(await page.locator('.wrapped-screen .sr-only').first().textContent());
  await expect(shown).toHaveText(String(final));
  return { seen, final };
};

const expectCounting = ({ seen, final }: { seen: number[]; final: number }) => {
  expect(final).toBeGreaterThan(100);
  // Se lo vio en valores intermedios, creciendo: no clavado en cero ni directo en el final.
  expect(seen.filter((value) => value > 0 && value < final).length).toBeGreaterThan(1);
  expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  expect(new Set(seen).size).toBeGreaterThan(2);
};

test('with motion allowed the screens animate and the main number counts up', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/wrapped/2026');
  expect(await walkSweeps(page)).toEqual({
    enter: 'wrapped-enter',
    sweepX: 'wrapped-sweep-x',
    sweepY: 'wrapped-sweep-y',
  });
  expectCounting(await watchCount(page));
});

test('with reduced motion the fade and the sweeps are off, and the number still counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/wrapped/2026');
  expect(await walkSweeps(page)).toEqual({ enter: 'none', sweepX: 'none', sweepY: 'none' });
  expectCounting(await watchCount(page));
});

test('the story moves on by itself, and the space bar pauses and resumes it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/wrapped/2026');
  await expect(activeSegments(page)).toHaveCount(1);

  // El segmento de la pantalla actual se va llenando; los que siguen están vacíos.
  const early = await fills(page);
  await page.waitForTimeout(800);
  const later = await fills(page);
  expect(later[0]).toBeGreaterThan(early[0]);
  expect(later[0]).toBeLessThan(1);
  expect(later.slice(1).every((fill) => fill === 0)).toBe(true);

  await pause(page);
  const paused = (await fills(page))[0];
  await page.waitForTimeout(1200);
  expect((await fills(page))[0]).toBeCloseTo(paused, 2);
  await expect(activeSegments(page)).toHaveCount(1);

  await pause(page);
  await expect(activeSegments(page)).toHaveCount(2, { timeout: 12_000 });
  // El anterior queda lleno, y el tiempo de la pantalla nueva arranca de cero.
  const next = await fills(page);
  expect(next[0]).toBe(1);
  expect(next[1]).toBeLessThan(0.3);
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
