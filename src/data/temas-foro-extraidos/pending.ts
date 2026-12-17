// What the `generar-temas-foro` skill reads and what it may not touch. Pure functions: the script
// of the skill (.claude/skills/generar-temas-foro/scripts/temas.ts) prints their result. Tested in
// pending.test.ts.

import { shortHash } from '@/components/conversations/conversation-utils';
import type { Conversation } from '@/data/whatsapp-conversations';
import type { RawTema } from '@/data/temas-foro-extraidos';

/** Whether the text is a real day written as `YYYY-MM-DD`. */
export const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // `2026-02-31` parses in some engines as March 3: only a date that survives the round trip.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const PENDING_USAGE = 'pending [--since YYYY-MM-DD]';

/**
 * The day `--since` gives in the arguments of `pending`, or `undefined` with no arguments. Anything
 * else throws, with the message the script prints.
 */
export const parseSince = (args: string[]): string | undefined => {
  if (args.length === 0) return undefined;
  const [flag, value, ...rest] = args;
  if (flag !== '--since' || rest.length > 0) throw new Error(`uso: ${PENDING_USAGE}`);
  if (!value || !isCalendarDate(value)) {
    throw new Error(
      `--since espera un día que exista, escrito YYYY-MM-DD (por ejemplo 2026-12-01), y llegó "${value ?? ''}"`,
    );
  }
  return value;
};

/** The day of the latest conversation that has a thread. */
export const lastTemaDate = (temas: Pick<RawTema, 'date'>[]): string | undefined =>
  temas
    .map(({ date }) => date)
    .sort()
    .at(-1);

// The same id as `temaId` (index.ts), without loading the real data.
const idOf = (conversation: Conversation) => `auto-${shortHash(conversation)}`;

export interface PendingConversations {
  /**
   * The day the reading starts from: `inclusive` says whether that day is read too. Absent when it
   * starts at the first conversation.
   */
  from?: { date: string; inclusive: boolean };
  /** How many conversations the period holds, with or without a thread. */
  inPeriod: number;
  /** The ones with no thread yet, oldest first. */
  pending: Conversation[];
}

/**
 * The conversations still to be read for a thread. With `since`, the ones from that day on,
 * inclusive. Without it, the ones dated after the last thread, or all of them when there is no
 * thread yet. A conversation that already has a thread is never listed.
 */
export const pendingConversations = (
  conversations: Conversation[],
  temas: Pick<RawTema, 'id' | 'date'>[],
  since?: string,
): PendingConversations => {
  const last = lastTemaDate(temas);
  // After that day, not from it: its conversations were read in the run that wrote that thread.
  // One added to that day later is listed with `since` (step 12 of extraer-generar-contenido).
  const inPeriod = conversations
    .filter(({ date }) => (since ? date >= since : !last || date > last))
    .sort((a, b) => a.date.localeCompare(b.date));
  const done = new Set(temas.map(({ id }) => id));
  const from = since
    ? { date: since, inclusive: true }
    : last
      ? { date: last, inclusive: false }
      : undefined;
  return {
    from,
    inPeriod: inPeriod.length,
    pending: inPeriod.filter((conversation) => !done.has(idOf(conversation))),
  };
};

// The same fields with the same values, whatever the order they are written in: a thread is a
// flat object of texts.
const sameTema = (a: RawTema, b: RawTema) => {
  const fields = (tema: RawTema) => JSON.stringify(Object.entries(tema).sort());
  return fields(a) === fields(b);
};

/**
 * What a run did to the threads that were already there, one line per problem: each of `before`
 * has to be in `after`, unchanged and in the same position. New threads only go at the end.
 */
export const changesToExisting = (before: RawTema[], after: RawTema[]): string[] =>
  before.flatMap((tema, index) => {
    const now = after[index];
    if (now && sameTema(now, tema)) return [];
    if (!after.some(({ id }) => id === tema.id)) return [`falta el tema ${tema.id}`];
    if (now?.id !== tema.id) return [`se movió el tema ${tema.id}`];
    return [`cambió el tema ${tema.id}`];
  });
