// Builds the data migration that publishes the extracted forum threads
// (temas.json) on /foro. Pure functions: the script of the skill
// (.claude/skills/generar-temas-foro/scripts/temas.ts) writes the file. Tested in
// migration.test.ts and, against a real Postgres, in migration.db.test.ts.

import type { RawTema } from '@/data/temas-foro-extraidos';

/** Every migration the script generates is named `<timestamp>_forum_extracted_posts`. */
export const MIGRATION_SUFFIX = 'forum_extracted_posts';

/** The ids the forum's migration (20261021160000_forum) gave its categories. */
export const categoryId = (slug: RawTema['category']) => `forum-cat-${slug}`;

/**
 * A SQL string literal. With `standard_conforming_strings` on (PostgreSQL's default) the quote is
 * the only character with a meaning inside one: backslashes and line breaks are plain text.
 */
export const sqlString = (text: string) => {
  if (text.includes('\0')) throw new Error('un texto con un carácter nulo no entra en PostgreSQL');
  return `'${text.replaceAll("'", "''")}'`;
};

// The ids also go, unquoted, in the header comment of the migration: only `auto-<hash>` fits.
const TEMA_ID = /^auto-[0-9a-z]+$/;

const THREADS_LINE = /^-- Threads \(\d+\): (.+)$/m;

/** The ids of the threads a migration generated here already holds. */
export const migratedIds = (sql: string): string[] => THREADS_LINE.exec(sql)?.[1].split(', ') ?? [];

/** The threads that no earlier generated migration holds. */
export const pendingTemas = (temas: RawTema[], earlierMigrations: string[]): RawTema[] => {
  const done = new Set(earlierMigrations.flatMap(migratedIds));
  return temas.filter(({ id }) => !done.has(id));
};

// Noon UTC of the day of the conversation: the same calendar day in every timezone the site is
// read from.
const row = (tema: RawTema) =>
  `(${[
    sqlString(tema.id),
    tema.member === undefined ? 'NULL::text' : sqlString(tema.member),
    sqlString(categoryId(tema.category)),
    `${sqlString(`${tema.date} 12:00:00`)}::timestamp(3)`,
    sqlString(tema.title),
    sqlString(tema.content),
  ].join(', ')})`;

// A text `sqlString` refuses is in no migration: one generated here never holds it.
const holds = (sql: string, tema: RawTema) => {
  try {
    return sql.includes(row(tema));
  } catch {
    return false;
  }
};

/**
 * The ids of the threads a generated migration would publish with something else than what
 * temas.json says now: changed or gone after it was generated.
 */
export const outdatedIds = (temas: RawTema[], sql: string): string[] =>
  migratedIds(sql).filter((id) => {
    const tema = temas.find((candidate) => candidate.id === id);
    return !tema || !holds(sql, tema);
  });

/** A migration generated here, as it is on disk: `sql` is absent when the folder has no file. */
export interface GeneratedMigration {
  name: string;
  sql?: string;
}

/**
 * Why the script can't write a new migration, or `undefined` when it can. `committed` holds the
 * names of every migration in the last commit. A generated migration that is committed may have
 * run already: this never asks to delete or rewrite one, and asks to restore one whose folder or
 * file is gone (a change to its file is caught before, by the clean check of the skill). One that
 * is not committed is this run's, and a run commits a single migration: it has to hold exactly
 * the threads temas.json has for it, and a thread added after it was generated goes into it, not
 * into another one.
 */
export const migrationsProblem = (
  temas: RawTema[],
  migrations: GeneratedMigration[],
  committed: Set<string>,
): { name: string; reason: string } | undefined => {
  const again = 'borrá esa carpeta y corré el comando de nuevo';
  const restore = 'restaurala con git checkout -- <esa carpeta>';
  const missing = [...committed]
    .filter((name) => name.endsWith(`_${MIGRATION_SUFFIX}`))
    .find((name) => !migrations.some((migration) => migration.name === name));
  if (missing) return { name: missing, reason: `no está, y está commiteada: ${restore}` };
  for (const { name, sql } of migrations) {
    // What deleting only the file of a migration leaves: git doesn't show the empty folder.
    if (sql === undefined) {
      const fix = committed.has(name) ? restore : again;
      return { name, reason: `no tiene migration.sql: ${fix}` };
    }
  }
  const pending = pendingTemas(
    temas,
    migrations.map(({ sql }) => sql ?? ''),
  );
  for (const { name, sql = '' } of migrations.filter(
    (migration) => !committed.has(migration.name),
  )) {
    const outdated = outdatedIds(temas, sql);
    if (outdated.length > 0) {
      return { name, reason: `no dice lo mismo que temas.json (${outdated.join(', ')}): ${again}` };
    }
    if (pending.length > 0) {
      const ids = pending.map(({ id }) => id).join(', ');
      return { name, reason: `no tiene los temas nuevos (${ids}): ${again}` };
    }
  }
  return undefined;
};

export const migrationSql = (temas: RawTema[]) => {
  if (temas.length === 0) throw new Error('no hay temas para migrar');
  const invalid = temas.find(({ id }) => !TEMA_ID.test(id));
  if (invalid) throw new Error(`el id de un tema no tiene la forma auto-<hash>: ${invalid.id}`);
  const rows = temas.map((tema) => {
    try {
      return row(tema);
    } catch (error) {
      throw new Error(`${tema.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  return `-- Data migration: forum threads extracted from the /conversaciones summaries
-- (src/data/temas-foro-extraidos/temas.json), each one published as the user linked to the member
-- who started the conversation (or with no author when there is none), dated the day of the conversation.
-- Generated by .claude/skills/generar-temas-foro/scripts/temas.ts: don't edit it by hand.
-- Threads (${temas.length}): ${temas.map(({ id }) => id).join(', ')}
-- Idempotent: a thread that already exists (same extractedId) is left untouched.
-- Every thread is inserted. Its author is the user linked to its member's WhatsApp name on
-- /vinculos; with no link, or with no member, authorId is NULL. extractedMember keeps the name.

INSERT INTO "ForumPost" ("id", "extractedId", "extractedMember", "title", "content", "authorId", "categoryId", "createdAt", "updatedAt", "activeAt")
SELECT tema."id", tema."id", tema."member", tema."title", tema."content", link."userId", tema."categoryId", tema."at", tema."at", tema."at"
FROM (VALUES
${rows.join(',\n')}
) AS tema ("id", "member", "categoryId", "at", "title", "content")
LEFT JOIN "IdentityLink" link ON link."source" = 'whatsapp' AND link."externalName" = tema."member"
ON CONFLICT ("extractedId") DO NOTHING;
`;
};

const stamp = (date: Date) => date.toISOString().replace(/\D/g, '').slice(0, 14);

const fromStamp = (value: string) =>
  new Date(value.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6Z'));

/**
 * `<YYYYMMDDHHMMSS>_forum_extracted_posts`, in UTC. Prisma applies migrations in name order, so it
 * always sorts after `latest`, the last migration there is, also when that one is dated ahead.
 */
export const migrationName = (now: Date, latest: string | undefined) => {
  const last = latest?.slice(0, 14);
  const current = stamp(now);
  const next =
    last && last >= current ? stamp(new Date(fromStamp(last).getTime() + 1000)) : current;
  return `${next}_${MIGRATION_SUFFIX}`;
};
