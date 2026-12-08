import type { FrameLocator, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

// La cinta del Wrapped en ~/inicio: está todo el año, una sola vez, y cambia de lugar solo con
// CSS, siguiendo las columnas del hero. Con el hero en una columna (menos de 1024 px) va arriba
// del panel de stats; con el hero en dos columnas (desde 1024 px) va abajo. Dentro de una ventana
// de PCN OS vale lo mismo con el ancho de la ventana. Acá se mide dónde quedó en pantalla. Solo
// lee: no hace falta crear datos.

/** Los 8 px que separan la cinta del panel, redondeados al pixel: el test los exige exactos. */
const GAP = 8;

/** La cinta dentro del contenido principal: la barra lateral tiene otra entrada "Wrapped". */
const ribbonIn = (root: Page | FrameLocator) =>
  root.getByRole('main').getByRole('link', { name: /^Wrapped \d{4}/ });

/** El panel de stats: el hermano de la cinta en el bloque que entra con ella. */
const panelIn = (root: Page | FrameLocator) =>
  ribbonIn(root)
    .locator('xpath=following-sibling::div')
    .filter({ hasText: '~/pcn $ stats --comunidad' });

/** Dónde está la cinta respecto del panel, y cuántos pixeles los separan. */
const placement = async (root: Page | FrameLocator) => {
  const ribbon = (await ribbonIn(root).boundingBox())!;
  const panel = (await panelIn(root).boundingBox())!;
  if (ribbon.y + ribbon.height <= panel.y) {
    return { ribbon: 'above', gap: Math.round(panel.y - (ribbon.y + ribbon.height)) };
  }
  if (ribbon.y >= panel.y + panel.height) {
    return { ribbon: 'below', gap: Math.round(ribbon.y - (panel.y + panel.height)) };
  }
  return { ribbon: 'overlapping', gap: 0 };
};

/** Una sola cinta, visible, que lleva a /wrapped, del lado `side` del panel y a 8 px. */
const expectRibbon = async (root: Page | FrameLocator, side: 'above' | 'below') => {
  await expect(ribbonIn(root)).toHaveCount(1);
  await expect(ribbonIn(root)).toBeVisible();
  await expect(ribbonIn(root)).toHaveAttribute('href', '/wrapped');
  await expect(panelIn(root)).toBeVisible();
  await expect.poll(() => placement(root)).toEqual({ ribbon: side, gap: GAP });
};

test.describe('classic layout', () => {
  for (const width of [390, 768, 1023]) {
    test(`at ${width}px the ribbon sits above the stats panel`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expectRibbon(page, 'above');
    });
  }

  for (const width of [1024, 1280, 1920]) {
    test(`at ${width}px the ribbon sits below the stats panel`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expectRibbon(page, 'below');
    });
  }

  test('resizing from 1280px to 390px and back moves the ribbon without reloading', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expectRibbon(page, 'below');
    // Una marca en la página: si se recargara, se perdería.
    await page.evaluate(() => Object.assign(window, { ribbonTestMark: true }));

    await page.setViewportSize({ width: 390, height: 900 });
    await expectRibbon(page, 'above');

    await page.setViewportSize({ width: 1280, height: 900 });
    await expectRibbon(page, 'below');
    expect(await page.evaluate(() => 'ribbonTestMark' in window)).toBe(true);
  });
});

test.describe('inside a window of PCN OS', () => {
  test.use({ osMode: 'full' });

  const osWindow = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
  const inWindow = (page: Page, name: string) => osWindow(page, name).frameLocator('iframe');
  const pageWidth = (page: Page, name: string) =>
    inWindow(page, name)
      .locator('html')
      .evaluate(() => innerWidth);

  /** Cambia el tamaño de la ventana desde su esquina de abajo a la derecha: su página queda de `width` de ancho. */
  const resizeTo = async (page: Page, name: string, width: number) => {
    const box = (await osWindow(page, name).boundingBox())!;
    const inner = (await osWindow(page, name).locator('iframe').boundingBox())!;
    const corner = { x: box.x + box.width - 3, y: box.y + box.height - 3 };
    await page.mouse.move(corner.x, corner.y);
    await page.mouse.down();
    await page.mouse.move(corner.x + width - inner.width, corner.y, { steps: 12 });
    await page.mouse.up();
    await expect.poll(() => pageWidth(page, name)).toBe(width);
  };

  test('the ribbon follows the width of the window: above while narrow, below when maximized', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(osWindow(page, 'Inicio')).toBeVisible();
    const home = inWindow(page, 'Inicio');
    await expect(home.locator('html[data-app-ready]')).toBeAttached({ timeout: 30_000 });
    /** Deja en el reporte el ancho de la página de la ventana en cada paso. */
    const note = async (step: string) => {
      const width = await pageWidth(page, 'Inicio');
      test
        .info()
        .annotations.push({ type: 'ancho de la ventana', description: `${step}: ${width} px` });
      return width;
    };

    // Tamaño inicial: más angosta que 1024 px, con el hero en una columna.
    expect(await note('inicial')).toBeLessThan(1024);
    await expectRibbon(home, 'above');

    // Achicada.
    await resizeTo(page, 'Inicio', 620);
    await note('achicada');
    await expectRibbon(home, 'above');

    // Maximizada: el hero pasa a dos columnas.
    await osWindow(page, 'Inicio').getByRole('button', { name: 'Maximizar' }).click();
    await expect.poll(() => pageWidth(page, 'Inicio')).toBeGreaterThanOrEqual(1024);
    await note('maximizada');
    await expectRibbon(home, 'below');

    // Restaurada: vuelve a una columna.
    await osWindow(page, 'Inicio').getByRole('button', { name: 'Restaurar' }).click();
    await expect.poll(() => pageWidth(page, 'Inicio')).toBeLessThan(1024);
    await note('restaurada');
    await expectRibbon(home, 'above');
  });
});
