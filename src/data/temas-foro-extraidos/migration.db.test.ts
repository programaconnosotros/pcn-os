import prisma from '@/lib/prisma';
import { quickUser, uid } from '@/test/db/actions-fixtures';
import { migrationSql } from './migration-sql';
import type { RawTema } from '.';

// The generated data migration against a real Postgres, run the way `prisma migrate` runs it: as
// one script. The SQL comes from the generator, never from a request.

const run = (temas: RawTema[]) =>
  // eslint-disable-next-line no-restricted-syntax -- a propósito: una migración es SQL en texto, y lo que se prueba es su escapado
  prisma.$executeRawUnsafe(migrationSql(temas));

const tema = (overrides: Partial<RawTema>): RawTema => ({
  id: `auto-${uid()}`,
  date: '2026-12-02',
  conversation: 'Una conversación',
  category: 'general',
  title: 'Un tema',
  content: 'Vengo probando algo.',
  ...overrides,
});

it('inserts every thread, as the linked user when there is one, and can run twice', async () => {
  const user = await quickUser();
  const [linked, unlinked] = [`Miembro ${uid()}`, `Miembro ${uid()}`];
  await prisma.identityLink.create({
    data: { source: 'whatsapp', externalName: linked, userId: user.id },
  });
  // A GitHub login with the same text is not a WhatsApp link.
  await prisma.identityLink.create({
    data: { source: 'github', externalName: unlinked, userId: user.id },
  });

  const content = "No es 'magia':\n\nit's just `SELECT '1'; --` y una barra \\n literal.";
  const temas: RawTema[] = [
    tema({
      member: linked,
      category: 'recursos',
      title: "El 'truco' de O'Brien",
      content,
    }),
    tema({ member: unlinked, date: '2026-12-03', title: 'Sin vínculo' }),
    tema({ date: '2026-12-04', title: 'Sin member' }),
  ];

  await run(temas);
  await run(temas);

  const ids = temas.map(({ id }) => id);
  const posts = await prisma.forumPost.findMany({
    where: { extractedId: { in: ids } },
    orderBy: { createdAt: 'asc' },
  });
  expect(posts).toHaveLength(3);
  const noon = new Date('2026-12-02T12:00:00.000Z');
  expect(posts[0]).toMatchObject({
    id: temas[0].id,
    extractedId: temas[0].id,
    extractedMember: linked,
    title: "El 'truco' de O'Brien",
    content,
    authorId: user.id,
    categoryId: 'forum-cat-recursos',
    createdAt: noon,
    updatedAt: noon,
    activeAt: noon,
    isPinned: false,
    isLocked: false,
  });
  // Not linked: no author, but the name is kept.
  expect(posts[1]).toMatchObject({
    id: temas[1].id,
    extractedMember: unlinked,
    authorId: null,
    title: 'Sin vínculo',
  });
  // No member at all: nothing in either column.
  expect(posts[2]).toMatchObject({
    id: temas[2].id,
    extractedMember: null,
    authorId: null,
    title: 'Sin member',
  });
});

it('runs with every member missing: the column keeps its text type', async () => {
  const temas = [tema({}), tema({ date: '2026-12-03' })];

  await run(temas);

  expect(
    await prisma.forumPost.count({
      where: {
        extractedId: { in: temas.map(({ id }) => id) },
        authorId: null,
        extractedMember: null,
      },
    }),
  ).toBe(2);
});
