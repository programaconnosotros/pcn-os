/**
 * @jest-environment node
 */
import { chooseFit, dropLevels, footerNote, roomFor, wrapText } from './export-image';
import type { EventosScreen, PortadaScreen } from './screens';

const base = { command: null, title: null, note: null };

const portada: PortadaScreen = {
  ...base,
  kind: 'portada',
  title: '// wrapped 2026',
  headline: 'El 2026 de la comunidad',
  tagline: 'Lo que hicimos y de qué hablamos este año en programaConNosotros.',
  treeCommand: 'tree wrapped/',
  branches: ['eventos', 'charlas', 'resumen'],
};

const eventos = (rows: number): EventosScreen => ({
  ...base,
  kind: 'eventos',
  command: 'eventos',
  title: '// eventos',
  hero: { value: rows, label: 'eventos organizados' },
  photos: { value: 3, label: 'fotos' },
  rows: Array.from({ length: rows }, (_, index) => ({
    title: `Meetup ${index + 1}`,
    place: 'UTN-FRT',
    date: '7 ene',
    photos: null,
  })),
  more: null,
});

const frame = {
  name: 'programaConNosotros',
  brand: '// wrapped 2026',
  address: 'programaconnosotros.com/wrapped/2026',
  note: null,
};
describe('wrapText', () => {
  it('breaks between words, never past the width', () => {
    expect(wrapText('* consejos y opiniones: datos hasta el 2 de octubre', 28)).toEqual([
      '* consejos y opiniones:',
      'datos hasta el 2 de octubre',
    ]);
    expect(wrapText('corto', 28)).toEqual(['corto']);
    expect(wrapText('', 28)).toEqual([]);
  });
});

describe('footerNote', () => {
  it('is the note of the screen behind an asterisk, without its prompt', () => {
    expect(footerNote('> consejos: datos hasta el 2 de octubre')).toBe(
      '* consejos: datos hasta el 2 de octubre',
    );
    expect(footerNote(null)).toBeNull();
  });
});

describe('dropLevels', () => {
  it('counts what a screen can lose, always keeping something of each list', () => {
    expect(dropLevels(eventos(9))).toBe(8);
    expect(dropLevels({ ...eventos(9), more: '+ 3 más' })).toBe(9);
    expect(dropLevels(portada)).toBe(0);
  });

  it('lets the picture of the biggest event give up height, when it has one', () => {
    const convocante = {
      ...base,
      kind: 'convocante' as const,
      subtitle: 'el más convocante',
      name: 'Meetup',
      nameSize: 'xl' as const,
      meta: '13 dic',
      stats: [],
      photoUrl: null,
      flyerUrl: null,
    };
    expect(dropLevels(convocante)).toBe(0);
    expect(dropLevels({ ...convocante, flyerUrl: '/events/flyer.webp' })).toBe(7);
    expect(dropLevels({ ...convocante, photoUrl: 'https://cdn.test/cover.webp' })).toBe(7);
  });
});

describe('roomFor', () => {
  it('leaves a story more room than a post, and less with a note of two lines', () => {
    const post = roomFor({ ...frame, format: 'post' });
    expect(roomFor({ ...frame, format: 'story' })).toBe(post + (1920 - 1350) - (250 - 72) * 2);
    const noted = { ...frame, note: '> consejos y opiniones: datos hasta el 2 de octubre' };
    expect(roomFor({ ...noted, format: 'post' })).toBeLessThan(post);
  });
});

describe('chooseFit', () => {
  /** A screen whose lines are `line` tall each: `lines` of them, less the ones it lost. */
  const heightOf = (lines: number, line = 40) =>
    jest.fn(async (_zoom: number, level: number) => (lines - level) * line);

  it('draws a short screen at twice its size, whole, measuring it once', async () => {
    const heightAt = heightOf(5);
    expect(await chooseFit(1000, 3, heightAt)).toEqual({ zoom: 2, level: 0, fits: true });
    expect(heightAt).toHaveBeenCalledTimes(1);
  });

  it('makes a screen smaller before taking anything from it', async () => {
    // 520 tall: 1040 at twice its size, 988 at 1.9.
    expect(await chooseFit(1000, 3, heightOf(13))).toEqual({ zoom: 1.9, level: 0, fits: true });
  });

  it('takes lines from the end only when it does not fit at the smallest', async () => {
    // 600 tall is 1050 at 1.75; without one line, 560 is 980.
    expect(await chooseFit(1000, 3, heightOf(15))).toEqual({ zoom: 1.75, level: 1, fits: true });
  });

  it('says so when it does not fit with everything it can lose gone', async () => {
    expect(await chooseFit(1000, 2, heightOf(40))).toEqual({ zoom: 1.75, level: 2, fits: false });
  });

  it('checks the real height at a bigger zoom, where the screen is narrower and may be taller', async () => {
    const heightAt = jest.fn(async (zoom: number) => (zoom > 1.75 ? 700 : 520));
    expect(await chooseFit(1000, 0, heightAt)).toEqual({ zoom: 1.75, level: 0, fits: true });
  });
});
