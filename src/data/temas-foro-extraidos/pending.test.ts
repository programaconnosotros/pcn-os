import { shortHash } from '@/components/conversations/conversation-utils';
import type { Conversation } from '@/data/whatsapp-conversations';
import {
  changesToExisting,
  isCalendarDate,
  lastTemaDate,
  parseSince,
  pendingConversations,
} from './pending';
import { temaId, type RawTema } from '.';

// What the generar-temas-foro skill lists to read, and its check that a run only appends
// (pending.ts).

const conversation = (date: string, title: string): Conversation => ({
  date,
  title,
  summary: 'Un resumen.',
  participants: [],
});

const temaOf = ({ date, title }: Conversation, overrides: Partial<RawTema> = {}): RawTema => ({
  id: `auto-${shortHash(conversation(date, title))}`,
  date,
  conversation: title,
  category: 'general',
  title: 'Un tema',
  content: 'Vengo probando algo.',
  ...overrides,
});

const november = conversation('2026-11-20', 'Noviembre');
const first = conversation('2026-12-01', 'Primera');
const sameDay = conversation('2026-12-01', 'Del mismo día');
const second = conversation('2026-12-05', 'Segunda');
const third = conversation('2026-12-09', 'Tercera');
// Out of order, as the month files of different months are not sorted among themselves.
const all = [second, first, third, november, sameDay];

const titles = (conversations: Conversation[]) => conversations.map(({ title }) => title);

describe('pendingConversations', () => {
  it('builds the same id as the data module', () => {
    // From that same day on: only the id can skip it.
    const done = [{ id: temaId(first), date: first.date }];
    expect(pendingConversations([first], done, first.date).pending).toEqual([]);
  });

  it('lists every conversation, oldest first, when there is no thread yet', () => {
    const result = pendingConversations(all, []);
    expect(titles(result.pending)).toEqual([
      'Noviembre',
      'Primera',
      'Del mismo día',
      'Segunda',
      'Tercera',
    ]);
    expect(result.from).toBeUndefined();
    expect(result.inPeriod).toBe(5);
  });

  it('lists only the conversations dated after the last thread', () => {
    // The threads are not sorted by date either: the last one is the latest day, not the last row.
    const result = pendingConversations(all, [temaOf(second), temaOf(november)]);
    expect(titles(result.pending)).toEqual(['Tercera']);
    expect(result.from).toEqual({ date: '2026-12-05', inclusive: false });
    expect(result.inPeriod).toBe(1);
  });

  it('lists from the --since day on, that day included', () => {
    const result = pendingConversations(all, [temaOf(third)], '2026-12-01');
    expect(titles(result.pending)).toEqual(['Primera', 'Del mismo día', 'Segunda']);
    expect(result.from).toEqual({ date: '2026-12-01', inclusive: true });
    expect(result.inPeriod).toBe(4);
  });

  it('always skips a conversation that already has a thread', () => {
    const temas = [temaOf(first), temaOf(second)];
    expect(titles(pendingConversations(all, temas, '2026-11-01').pending)).toEqual([
      'Noviembre',
      'Del mismo día',
      'Tercera',
    ]);
  });
});

describe('lastTemaDate', () => {
  it('is the latest day, wherever its thread sits', () => {
    expect(lastTemaDate([temaOf(second), temaOf(first)])).toBe('2026-12-05');
    expect(lastTemaDate([])).toBeUndefined();
  });
});

describe('parseSince', () => {
  it('takes no arguments as no day, and a real day after --since as that day', () => {
    expect(parseSince([])).toBeUndefined();
    expect(parseSince(['--since', '2026-12-01'])).toBe('2026-12-01');
  });

  it('refuses a day that does not exist or is missing', () => {
    for (const args of [['--since', '2026-02-31'], ['--since']]) {
      expect(() => parseSince(args)).toThrow(/^--since espera un día que exista/);
    }
  });

  it('refuses another flag or an argument too many', () => {
    for (const args of [
      ['--sinse', '2026-12-01'],
      ['--since', '2026-12-01', 'x'],
    ]) {
      expect(() => parseSince(args)).toThrow('uso: pending [--since YYYY-MM-DD]');
    }
  });
});

describe('isCalendarDate', () => {
  it('takes only a real day written as YYYY-MM-DD', () => {
    expect(isCalendarDate('2026-12-01')).toBe(true);
    expect(isCalendarDate('2026-02-31')).toBe(false);
    expect(isCalendarDate('2026-13-01')).toBe(false);
    expect(isCalendarDate('2026-12-1')).toBe(false);
    expect(isCalendarDate('01-12-2026')).toBe(false);
    expect(isCalendarDate('2026-12-01T10:00')).toBe(false);
    expect(isCalendarDate('ayer')).toBe(false);
    expect(isCalendarDate('')).toBe(false);
  });
});

describe('changesToExisting', () => {
  const before = [temaOf(first), temaOf(second)];

  it('accepts new threads at the end, with or without a member', () => {
    const added = [temaOf(third, { member: 'Leandro Contrera' }), temaOf(november)];
    expect(changesToExisting(before, [...before, ...added])).toEqual([]);
    expect(changesToExisting(before, before)).toEqual([]);
    expect(changesToExisting([], added)).toEqual([]);
  });

  it('takes a thread whose fields are only written in another order as unchanged', () => {
    const { id, ...rest } = before[0];
    expect(changesToExisting(before, [{ ...rest, id }, before[1]])).toEqual([]);
  });

  it('reports a thread that changed', () => {
    const edited = [temaOf(first, { title: 'Otro título' }), temaOf(second)];
    expect(changesToExisting(before, edited)).toEqual([`cambió el tema ${before[0].id}`]);
  });

  it('reports a thread that lost or gained its member', () => {
    const edited = [temaOf(first, { member: 'Leandro Contrera' }), temaOf(second)];
    expect(changesToExisting(before, edited)).toEqual([`cambió el tema ${before[0].id}`]);
    expect(changesToExisting(edited, before)).toEqual([`cambió el tema ${before[0].id}`]);
  });

  it('reports a thread that is gone', () => {
    expect(changesToExisting(before, [temaOf(first)])).toEqual([`falta el tema ${before[1].id}`]);
  });

  it('reports the threads a new one pushed down', () => {
    expect(changesToExisting(before, [temaOf(third), ...before])).toEqual([
      `se movió el tema ${before[0].id}`,
      `se movió el tema ${before[1].id}`,
    ]);
  });

  it('reports threads that swapped places', () => {
    expect(changesToExisting(before, [before[1], before[0]])).toEqual([
      `se movió el tema ${before[0].id}`,
      `se movió el tema ${before[1].id}`,
    ]);
  });
});
