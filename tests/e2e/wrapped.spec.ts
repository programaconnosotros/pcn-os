import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

// El wrapped del año (/wrapped/[year]): una historia de pantallas que se recorre con clicks o
// flechas. Solo lee: no hace falta crear datos.

const progress = (page: Page) => page.getByRole('progressbar');
const activeSegments = (page: Page) => progress(page).locator('[data-active]');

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
      countUp: name('.wrapped-screen .count-up'),
    };
  });

// Recorre las pantallas hasta haber visto un barrido de cada eje y devuelve lo que declaran.
const walkSweeps = async (page: Page) => {
  const total = await progress(page).locator('> div').count();
  const seen = { enter: null, sweepX: null, sweepY: null, countUp: null } as Record<
    string,
    string | null
  >;
  for (let index = 0; index < total; index++) {
    const names = await animationNames(page);
    for (const key of Object.keys(seen)) seen[key] ??= names[key as keyof typeof names];
    if (index < total - 1) await page.keyboard.press('ArrowRight');
  }
  return seen;
};

test('the animations are declared when motion is allowed', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/wrapped/2026');
  expect(await walkSweeps(page)).toEqual({
    enter: 'wrapped-enter',
    sweepX: 'wrapped-sweep-x',
    sweepY: 'wrapped-sweep-y',
    countUp: 'count-up',
  });
});

test('with reduced motion nothing animates and the numbers are the final ones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/wrapped/2026');
  expect(await walkSweeps(page)).toEqual({
    enter: 'none',
    sweepX: 'none',
    sweepY: 'none',
    countUp: 'none',
  });

  // The main number of a screen is in the page as its final value, not as a count from 0.
  await page.goto('/wrapped/2026');
  await page.keyboard.press('ArrowRight');
  const main = page.getByRole('main');
  const finals = await main.locator('.wrapped-screen .sr-only').allTextContents();
  expect(finals.length).toBeGreaterThan(0);
  for (const text of finals) expect(text).toMatch(/\d/);
  await expect(main.locator('.wrapped-screen .count-up').first()).toHaveCSS(
    'animation-name',
    'none',
  );
});
