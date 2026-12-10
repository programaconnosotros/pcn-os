import type { Locator, Page } from '@playwright/test';
import { createUser, signIn, uniqueId } from './support/content-helpers';
import { expect as baseExpect, test } from './support/fixtures';

// /feed: una charla recomendada aparece el día que se aprueba, se mira ahí mismo y se guarda para
// ver después o se marca como vista. Las marcas son por usuario, así que el test usa uno propio.
// El feed se actualiza solo: lo nuevo aparece, lo borrado se va y las marcas hechas en otra
// pestaña se ven sin recargar.

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 20_000 });

/** Activa un toggle con sesión iniciada; reintenta si el click llegó antes que las marcas. */
const press = async (button: Locator) => {
  await expect(async () => {
    if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 1_000 });
  }).toPass();
};

const feedRow = (page: Page, title: string) =>
  page
    .getByRole('main')
    .getByRole('article')
    .filter({ has: page.getByRole('link', { name: title, exact: true }) });

test('TC-FEED-001 Mirar una charla recomendada desde el feed y guardarla para después', async ({
  page,
  db,
}) => {
  test.slow();
  // Una charla externa de las que carga la migración, aprobada recién: vuelve a ser noticia
  const talk = await db.recommendation.findFirstOrThrow({
    where: { kind: 'VIDEO', isTalk: true, status: 'APPROVED' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, slug: true, title: true },
  });
  await db.recommendation.update({ where: { id: talk.id }, data: { reviewedAt: new Date() } });

  // El primer login de un usuario nuevo escribe en User, y eso vence el feed cacheado
  const viewer = await createUser(db, 'e2e-feed');
  await signIn(page, viewer);
  await page.goto('/feed');

  const row = feedRow(page, talk.title);
  await expect(row).toBeVisible();
  await expect(row).toContainText('charla recomendada');

  await row.getByRole('button', { name: `Reproducir ${talk.title}` }).click();
  await expect(row.locator('iframe')).toHaveAttribute(
    'src',
    `https://www.youtube-nocookie.com/embed/${talk.slug}?autoplay=1&rel=0`,
  );

  await press(row.getByRole('button', { name: 'ver después', exact: true }));
  const marks = () =>
    db.contentMark.findMany({
      where: { userId: viewer.id, contentType: 'video' },
      select: { contentId: true, mark: true },
    });
  await expect.poll(marks).toEqual([{ contentId: talk.slug, mark: 'later' }]);

  // La lista de "ver después" vive con las charlas externas
  await page.goto('/charlas?tab=externas');
  await page
    .getByRole('group', { name: 'Filtrar por estado' })
    .getByRole('button', { name: 'ver después' })
    .click();
  await expect(page.getByRole('main').getByRole('button', { name: talk.title })).toBeVisible();

  // Marcarla como vista la saca de "ver después"
  await page.goto('/feed');
  await press(feedRow(page, talk.title).getByRole('button', { name: 'visto', exact: true }));
  await expect.poll(marks).toEqual([{ contentId: talk.slug, mark: 'watched' }]);
});

test('TC-FEED-002 El feed abierto muestra lo nuevo y saca lo borrado sin recargar', async ({
  page,
  db,
}) => {
  test.slow();
  const author = await createUser(db, 'e2e-feed-live');
  await signIn(page, author);
  const feed = await page.context().newPage();
  await feed.goto('/feed');
  await expect(feed.getByRole('heading', { level: 1 })).toBeVisible();

  // Un consejo publicado en otra pestaña llega al feed, resaltado
  await page.goto('/consejos');
  await page.getByRole('button', { name: 'publicarConsejo();' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publicar un consejo' });
  const content = `Consejo ${uniqueId('e2e-feed')}`;
  const textbox = dialog.getByPlaceholder('Escribí acá tu consejo...');
  await expect(async () => {
    await textbox.fill(content);
    await expect(textbox).toHaveValue(content, { timeout: 1_000 });
  }).toPass();
  await dialog.getByRole('button', { name: 'publicar();' }).click();
  await expect(page.getByText('Consejo publicado! 👏')).toBeVisible();

  // La cinta de novedades también lo muestra: el del feed es el encabezado del ítem
  const item = feed.getByRole('main').getByRole('heading', { name: content, exact: true });
  await expect(item).toBeVisible();
  await expect(
    feed.getByRole('main').locator('[data-fresh]').getByRole('heading', { name: content }),
  ).toBeVisible();

  // Borrarlo lo saca del feed abierto
  const card = page.getByRole('article').filter({ hasText: content });
  await card.getByRole('button', { name: 'Opciones' }).click();
  await page.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(card).toHaveCount(0);
  await expect(item).toHaveCount(0);
});

test('TC-FEED-003 Marcar una charla como vista en /charlas la marca en el feed abierto', async ({
  page,
  db,
}) => {
  test.slow();
  const talk = await db.recommendation.findFirstOrThrow({
    where: { kind: 'VIDEO', isTalk: true, status: 'APPROVED' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, slug: true, title: true },
  });
  await db.recommendation.update({ where: { id: talk.id }, data: { reviewedAt: new Date() } });

  // El primer login de un usuario nuevo escribe en User, y eso vence el feed cacheado
  const viewer = await createUser(db, 'e2e-feed-marks');
  await signIn(page, viewer);
  const feed = await page.context().newPage();
  await feed.goto('/feed');
  const row = feedRow(feed, talk.title);
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'visto', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  await page.goto('/charlas?tab=externas');
  const cell = page
    .getByRole('main')
    .getByRole('button', { name: talk.title, exact: true })
    .locator('xpath=ancestor::div[1]');
  await press(cell.getByRole('button', { name: 'visto', exact: true }));
  await expect
    .poll(() =>
      db.contentMark.count({ where: { userId: viewer.id, contentId: talk.slug, mark: 'watched' } }),
    )
    .toBe(1);

  // La pestaña del feed se entera sin recargar
  await expect(row).toContainText('✓ visto');
  await expect(row.getByRole('button', { name: 'visto', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
