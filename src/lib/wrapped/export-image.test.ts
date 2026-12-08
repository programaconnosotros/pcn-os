/**
 * @jest-environment node
 */
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import sharp from 'sharp';
import { COUNT_MS, planEntrance, SCAN_MS } from '@/components/wrapped/terminal-entrance';
import { EXPORT_FORMAT_NAMES, EXPORT_FORMATS } from './export';
import {
  chooseDrawnFit,
  chooseFit,
  drawFrame,
  drawWrappedExport,
  dropLevels,
  entrancePieces,
  exportElement,
  FOOTER_FADE_MS,
  footerNote,
  noteLines,
  prepareWrappedExport,
  renderWrappedExport,
  roomFor,
  typedWords,
  wrapText,
} from './export-image';
import {
  buildWrappedScreens,
  type CierreScreen,
  type EventosScreen,
  type LinksScreen,
  type PortadaScreen,
  type WrappedScreen,
} from './screens';
import { wrappedInput } from './screens.fixture';

type Drawn = { element: ReactElement; width: number; height: number };

/** Every picture the engine was asked for, in order. */
const drawn: Drawn[] = [];
/** The row a picture ends at, by the test: the engine itself doesn't run under Jest. */
let endOf: (_picture: Drawn) => number = () => 100;
/** The rows a screen drawn alone has something in, by the test. */
let inkOf: (_picture: Drawn) => [first: number, last: number] | null = () => null;

// The engine that draws the images, replaced by one that draws nothing of the screens: only the
// line a screen is measured with, at the row the test says the screen ends, or, when the screen
// is drawn alone, without that line, the rows the test says it fills.
jest.mock('next/og', () => ({
  ImageResponse: class {
    private element: ReactElement;
    private size: { width: number; height: number };

    constructor(element: ReactElement, size: { width: number; height: number }) {
      this.element = element;
      this.size = size;
    }

    async arrayBuffer() {
      const { width, height } = this.size;
      const picture = { element: this.element, width, height };
      drawn.push(picture);
      const pixels = Buffer.alloc(width * height * 3);
      if (Children.count((this.element as Box).props.children) > 1) {
        const end = endOf(picture);
        for (let row = end; row < Math.min(end + 2, height); row++) {
          for (let column = 0; column < 4; column++) {
            const at = (row * width + column) * 3;
            pixels[at] = pixels[at + 2] = 255;
          }
        }
      } else {
        const [first, last] = inkOf(picture) ?? [1, 0];
        pixels.fill(255, first * width * 3, (last + 1) * width * 3);
      }
      return sharp(pixels, { raw: { width, height, channels: 3 } })
        .png()
        .toBuffer();
    }
  },
}));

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

const NOTE = '> consejos y opiniones: datos hasta el 2 de octubre';
const LOGO = 'data:image/png;base64,logo';

type Box = ReactElement<{ style?: Record<string, unknown>; src?: string; children?: ReactNode }>;

const boxesOf = (node: Box) =>
  Children.toArray(node.props.children).filter(isValidElement) as Box[];

/** Every text under `node`, in the order it is drawn. */
const textsOf = (node: ReactNode): string[] => {
  if (typeof node === 'string') return [node];
  if (!isValidElement(node)) return [];
  return Children.toArray((node as Box).props.children).flatMap(textsOf);
};

/** The source of every image under `node`. */
const imagesOf = (node: Box): string[] => [
  ...(node.type === 'img' && node.props.src ? [node.props.src] : []),
  ...boxesOf(node).flatMap(imagesOf),
];

const body = createElement('div', null, 'la pantalla');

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

describe('noteLines', () => {
  it('gives the note of a post the whole width, breaking it only when it does not fit', () => {
    expect(noteLines({ ...frame, format: 'post' })).toEqual([]);
    expect(noteLines({ ...frame, format: 'post', note: NOTE })).toEqual([
      '* consejos y opiniones: datos hasta el 2 de octubre',
    ]);
    // 65 characters of the footer fit in the width of the image.
    const long = `> ${Array.from({ length: 14 }, () => 'dato').join(' ')}`;
    const lines = noteLines({ ...frame, format: 'post', note: long });
    expect(lines).toEqual([`* ${Array.from({ length: 12 }, () => 'dato').join(' ')}`, 'dato dato']);
    expect(lines[0]).toHaveLength(61);
  });

  it('keeps the note of a story in the width the address leaves, what it is about on its own line', () => {
    expect(noteLines({ ...frame, format: 'story', note: NOTE })).toEqual([
      '* consejos y opiniones:',
      'datos hasta el 2 de octubre',
    ]);
  });
});

describe('roomFor', () => {
  it('gives a post the height the header of a story takes', () => {
    // The margins, the gap over the footer and the footer: its border and one line.
    expect(roomFor({ ...frame, format: 'post' })).toBeCloseTo(1350 - 72 * 2 - 44 - (28 + 28.8));
    // A story also has the logo and the gap under it.
    expect(roomFor({ ...frame, format: 'story' })).toBeCloseTo(
      1920 - 250 * 2 - 84 - 44 * 2 - (28 + 28.8),
    );
  });

  it('takes a line from a post for each line of its note, under the address', () => {
    const post = roomFor({ ...frame, format: 'post' });
    expect(roomFor({ ...frame, format: 'post', note: NOTE })).toBeCloseTo(post - 28.8);
  });

  it('takes a line from a story only when its note, next to the address, has two', () => {
    const story = roomFor({ ...frame, format: 'story' });
    expect(roomFor({ ...frame, format: 'story', note: '> hasta octubre' })).toBeCloseTo(story);
    expect(roomFor({ ...frame, format: 'story', note: NOTE })).toBeCloseTo(story - 28.8);
  });
});

describe('drawFrame', () => {
  it('draws a post without a header: no logo, no name, the screen first', () => {
    const image = drawFrame({ ...frame, format: 'post' }, LOGO, body) as Box;
    const [screen, footer, ...rest] = boxesOf(image);
    expect(rest).toEqual([]);
    expect(textsOf(screen)).toEqual(['la pantalla']);
    expect(imagesOf(image)).toEqual([]);
    expect(textsOf(image)).not.toContain('programaConNosotros');
    expect(textsOf(image)).toEqual([
      'la pantalla',
      'programaconnosotros.com/wrapped/2026',
      '// wrapped 2026',
    ]);
    expect(image.props.style).toMatchObject({ width: 1080, height: 1350, paddingTop: 72 });
    expect(footer.props.style).toMatchObject({ borderTop: '2px solid #262626' });
  });

  it('puts which wrapped it is in the footer of a post, in green, on the line of the address', () => {
    const image = drawFrame({ ...frame, format: 'post' }, null, body) as Box;
    const footer = boxesOf(image)[1];
    expect(footer.props.style).toMatchObject({ fontSize: 24, color: '#8a8a8a' });
    const [line, ...under] = boxesOf(footer);
    expect(under).toEqual([]);
    expect(line.props.style).toMatchObject({ justifyContent: 'space-between' });
    const [address, brand] = boxesOf(line);
    expect(textsOf(address)).toEqual(['programaconnosotros.com/wrapped/2026']);
    expect(textsOf(brand)).toEqual(['// wrapped 2026']);
    expect(brand.props.style).toMatchObject({ color: '#04f4be' });
    // Neither sets a size of its own: both have the one of the footer.
    expect(address.props.style).not.toHaveProperty('fontSize');
    expect(brand.props.style).not.toHaveProperty('fontSize');
  });

  it('puts the note of a post on a line of its own under the address, on the left', () => {
    const image = drawFrame({ ...frame, format: 'post', note: NOTE }, null, body) as Box;
    const footer = boxesOf(image)[1];
    expect(footer.props.style).toMatchObject({ flexDirection: 'column' });
    expect(footer.props.style).not.toHaveProperty('alignItems');
    const [line, ...under] = boxesOf(footer);
    expect(textsOf(line)).toEqual(['programaconnosotros.com/wrapped/2026', '// wrapped 2026']);
    expect(under.map(textsOf)).toEqual([['* consejos y opiniones: datos hasta el 2 de octubre']]);
    expect(under[0].props.style).not.toHaveProperty('color');
    expect(under[0].props.style).not.toHaveProperty('fontSize');
  });

  it('keeps the story as it was: the logo, the name and which wrapped it is, over the screen', () => {
    const image = drawFrame({ ...frame, format: 'story', note: NOTE }, LOGO, body) as Box;
    const [header, screen, footer, ...rest] = boxesOf(image);
    expect(rest).toEqual([]);
    expect(image.props.style).toMatchObject({
      width: 1080,
      height: 1920,
      paddingTop: 250,
      gap: 44,
    });

    expect(header.props.style).toMatchObject({ height: 84, justifyContent: 'space-between' });
    expect(imagesOf(header)).toEqual([LOGO]);
    expect(textsOf(header)).toEqual(['programaConNosotros', '// wrapped 2026']);
    const [name, brand] = boxesOf(header);
    expect(boxesOf(name)[1].props.style).toMatchObject({ fontSize: 30, fontWeight: 700 });
    expect(brand.props.style).toMatchObject({ fontSize: 28, color: '#04f4be' });

    expect(textsOf(screen)).toEqual(['la pantalla']);

    // The address on the left and the note on the right, on the same line; nothing else.
    expect(footer.props.style).toEqual({
      display: 'flex',
      flexShrink: 0,
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      borderTop: '2px solid #262626',
      paddingTop: 26,
      fontSize: 24,
      lineHeight: 1.2,
      color: '#8a8a8a',
    });
    const [address, note] = boxesOf(footer);
    expect(textsOf(address)).toEqual(['programaconnosotros.com/wrapped/2026']);
    expect(note.props.style).toMatchObject({ flexDirection: 'column', alignItems: 'flex-end' });
    expect(textsOf(note)).toEqual(['* consejos y opiniones:', 'datos hasta el 2 de octubre']);
    expect(textsOf(footer)).not.toContain('// wrapped 2026');
  });

  it('draws the header of a story without the logo when it cannot be had', () => {
    const image = drawFrame({ ...frame, format: 'story' }, null, body) as Box;
    expect(imagesOf(image)).toEqual([]);
    expect(textsOf(boxesOf(image)[0])).toEqual(['programaConNosotros', '// wrapped 2026']);
  });
});

describe('chooseDrawnFit', () => {
  /** A screen that fits at the zooms and levels listed, as `zoom@level`. */
  const fitting = (...fits: string[]) =>
    jest.fn(async (zoom: number, level: number) => fits.includes(`${zoom}@${level}`));

  it('takes the biggest zoom the screen fits at, whole', async () => {
    const fitsAt = fitting('2@0', '1.9@0', '1.75@0');
    expect(await chooseDrawnFit(3, fitsAt)).toEqual({ zoom: 2, level: 0, fits: true });
    expect(fitsAt).toHaveBeenCalledTimes(1);
  });

  it('asks about every zoom: fitting at one says nothing about its neighbours', async () => {
    // It fits at the smallest and not at the next, which a narrower screen would not predict.
    const fitsAt = fitting('1.7@0');
    expect(await chooseDrawnFit(3, fitsAt)).toEqual({ zoom: 1.7, level: 0, fits: true });
    expect(fitsAt.mock.calls).toEqual([
      [2, 0],
      [1.9, 0],
      [1.85, 0],
      [1.8, 0],
      [1.75, 0],
      [1.7, 0],
    ]);
  });

  it('makes a screen smaller before taking anything from it, then as big as what it lost allows', async () => {
    expect(await chooseDrawnFit(3, fitting('1.75@0', '2@1'))).toEqual({
      zoom: 1.75,
      level: 0,
      fits: true,
    });
    // Down to the smallest there is: whole at 1.7 comes before bigger without a line.
    expect(await chooseDrawnFit(3, fitting('1.7@0', '2@1'))).toEqual({
      zoom: 1.7,
      level: 0,
      fits: true,
    });
    expect(await chooseDrawnFit(3, fitting('1.9@2', '1.75@2', '2@3'))).toEqual({
      zoom: 1.9,
      level: 2,
      fits: true,
    });
  });

  it('says so when it fits at no zoom with everything it can lose gone', async () => {
    const fitsAt = fitting();
    expect(await chooseDrawnFit(2, fitsAt)).toEqual({ zoom: 1.7, level: 2, fits: false });
    expect(fitsAt).toHaveBeenCalledTimes(18);
  });
});

describe('renderWrappedExport', () => {
  const links: LinksScreen = {
    ...base,
    kind: 'links',
    command: 'links',
    title: '// links',
    hero: { value: 353, label: 'links compartidos' },
    stats: [{ value: 148, label: 'sitios' }],
    summary: null,
    sites: { ariaLabel: 'sitios', bars: [{ label: 'github.com', value: 53 }] },
    monthly: null,
  };

  const cierre: CierreScreen = {
    ...base,
    kind: 'cierre',
    year: 2026,
    name: 'programaConNosotros',
    theme: 'ia',
    grid: [{ value: 9, label: 'eventos organizados' }],
    site: 'programaconnosotros.com',
  };

  const pictures = { logo: null, picture: null };

  // The links of 2026 as the engine draws them. Unzoomed, by the zoom they are measured for:
  // the chart grows with the width, so the screen is at its shortest when it is at its
  // narrowest. And drawn at each zoom, which is not always the unzoomed height times the zoom.
  const UNZOOMED: Record<string, number> = { 2: 594, 1.9: 601, 1.85: 604, 1.8: 608, 1.75: 612 };
  const DRAWN: Record<string, number> = { 2: 1184, 1.9: 1139, 1.85: 1114, 1.8: 1119, 1.75: 1069 };

  /** The zoom a picture of the links is drawn at: the gap between its blocks is 34 unzoomed. */
  const zoomOf = ({ element }: Drawn) => {
    const [screen] = boxesOf(element as Box);
    return Number((Number(screen.props.style?.gap) / 34).toFixed(2));
  };

  const linksEnd = (picture: Drawn) => {
    if (picture.width === 1080) return 0; // The image itself.
    const zoom = zoomOf(picture);
    return zoom === 1 ? UNZOOMED[String(Number((936 / picture.width).toFixed(2)))] : DRAWN[zoom];
  };

  beforeEach(() => {
    drawn.length = 0;
    endOf = () => 100;
    inkOf = () => null;
  });

  it('fits a post by drawing it at each zoom: the links go in whole at the only zoom they fit at', async () => {
    endOf = linksEnd;
    const { fit } = await renderWrappedExport({
      ...frame,
      format: 'post',
      screen: links,
      pictures,
    });
    // 1105.2 of room. Worked out from the height at twice the size (594 x 1.85 = 1098.9) the
    // links would go in at 1.85, where they are 1114 tall and the months are cut.
    expect(fit).toEqual({ zoom: 1.75, level: 0, fits: true });

    const tries = drawn.slice(0, -1);
    expect(tries.map(zoomOf)).toEqual([2, 1.9, 1.85, 1.8, 1.75]);
    // Each try is as wide as the screen is in the image and as tall as its room, so a screen
    // that ends out of the picture does not fit.
    for (const { width, height } of tries)
      expect({ width, height }).toEqual({ width: 936, height: 1106 });
    expect(
      zoomOf({
        ...drawn[drawn.length - 1],
        element: boxesOf(drawn[drawn.length - 1].element as Box)[0],
      }),
    ).toBe(1.75);
  });

  it('does not call a post whole when it is cut at every zoom', async () => {
    endOf = (picture) => (picture.width === 1080 ? 0 : 1106);
    const { fit } = await renderWrappedExport({
      ...frame,
      format: 'post',
      screen: links,
      pictures,
    });
    expect(fit).toEqual({ zoom: 1.7, level: 0, fits: false });
  });

  it('keeps the three cards of the post of Opiniones: smaller letters before a card less', async () => {
    const opiniones = buildWrappedScreens(wrappedInput()).find(
      (screen) => screen.kind === 'opiniones',
    )!;
    expect(opiniones.cards).toHaveLength(3);
    const headings = opiniones.cards.map(({ heading }) => heading);
    const cardsIn = (element: ReactNode) =>
      headings.filter((heading) => textsOf(element).includes(heading)).length;
    // As with the data of the year: the three cards only go in at 1.7, and at any zoom with
    // one card less. The gap between the blocks of the screen is 24 unzoomed.
    endOf = (picture) => {
      if (picture.width === 1080) return 0;
      const [screen] = boxesOf(picture.element as Box);
      const zoom = Number((Number(screen.props.style?.gap) / 24).toFixed(2));
      return zoom === 1.7 || cardsIn(picture.element) < 3 ? 1000 : 1200;
    };
    const { fit } = await renderWrappedExport({
      ...frame,
      format: 'post',
      screen: opiniones,
      pictures,
    });
    expect(fit).toEqual({ zoom: 1.7, level: 0, fits: true });
    expect(cardsIn(drawn[drawn.length - 1].element)).toBe(3);
    // Every zoom was tried with the three cards; none without one.
    expect(drawn.slice(0, -1).map(({ element }) => cardsIn(element))).toEqual([3, 3, 3, 3, 3, 3]);
  });

  it('counts a post that ends on the last row of its room as whole, and one row further as cut', async () => {
    endOf = (picture) => (picture.width === 1080 ? 0 : zoomOf(picture) === 2 ? 1106 : 1105);
    const { fit } = await renderWrappedExport({
      ...frame,
      format: 'post',
      screen: links,
      pictures,
    });
    expect(fit).toEqual({ zoom: 1.9, level: 0, fits: true });
  });

  it('keeps fitting a story from its unzoomed height, measured once when it fits at twice its size', async () => {
    endOf = linksEnd;
    const { fit } = await renderWrappedExport({
      ...frame,
      format: 'story',
      screen: links,
      pictures,
    });
    expect(fit).toEqual({ zoom: 2, level: 0, fits: true });
    expect(drawn).toHaveLength(2);
    expect(drawn[0]).toMatchObject({ width: 468, height: 1400 });
    expect(zoomOf(drawn[0])).toBe(1);
  });

  /** The lines drawn across the image: the boxes with a border on top. */
  const linesOf = (node: Box): Box[] => [
    ...(node.props.style?.borderTop ? [node] : []),
    ...boxesOf(node).flatMap(linesOf),
  ];

  it('draws one line in the post of the closing, the one of the footer', async () => {
    await renderWrappedExport({ ...frame, format: 'post', screen: cierre, pictures });
    const image = drawn[drawn.length - 1].element as Box;
    const [screen, footer] = boxesOf(image);
    expect(linesOf(screen)).toEqual([]);
    expect(linesOf(image)).toEqual([footer]);
    expect(textsOf(screen)).toContain('eventos organizados');
  });

  /** The box of the screen in the last image drawn, after the header when there is one. */
  const screenOf = (format: 'post' | 'story') =>
    boxesOf(drawn[drawn.length - 1].element as Box)[format === 'post' ? 0 : 1];

  it('centers the closing of a post by what is drawn: the same room over it and under it', async () => {
    // Alone, it has nothing in its first 30 rows (a margin and the leading of the year) and
    // ends at row 925: 896 rows drawn, in 1076.4 of room (the footer has a line for the note).
    inkOf = () => [30, 925];
    const noted = { ...frame, note: NOTE };
    const { fit } = await renderWrappedExport({
      ...noted,
      format: 'post',
      screen: cierre,
      pictures,
    });
    expect(fit).toEqual({ zoom: 2, level: 0, fits: true });

    // Drawn once to see that it fits, once alone to see where it starts and ends, and the image.
    expect(drawn).toHaveLength(3);
    expect(drawn[1]).toMatchObject({ width: 936, height: 1077 });
    expect(boxesOf(drawn[1].element as Box)).toHaveLength(1);

    // 90.2 over the year and 90.2 under the last figure: it starts 60.2 down, less its own 30.
    const { paddingTop, ...style } = screenOf('post').props.style as { paddingTop: number };
    expect(paddingTop).toBeCloseTo((1076.4 - 896) / 2 - 30);
    expect(style).toEqual({
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      overflow: 'hidden',
    });
  });

  it('leaves the closing of a post at the top when it fills its room', async () => {
    inkOf = () => [0, 1105];
    await renderWrappedExport({ ...frame, format: 'post', screen: cierre, pictures });
    expect(screenOf('post').props.style).not.toHaveProperty('paddingTop');
  });

  it('centers nothing else: the other posts and every story start at the top of their room', async () => {
    inkOf = () => [30, 925];
    await renderWrappedExport({ ...frame, format: 'post', screen: links, pictures });
    expect(drawn).toHaveLength(2);
    expect(screenOf('post').props.style).not.toHaveProperty('paddingTop');

    drawn.length = 0;
    await renderWrappedExport({ ...frame, format: 'story', screen: cierre, pictures });
    expect(drawn).toHaveLength(2);
    expect(screenOf('story').props.style).toEqual({
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      overflow: 'hidden',
    });
  });

  it('keeps the line that closes the list in the story of the closing', async () => {
    await renderWrappedExport({ ...frame, format: 'story', screen: cierre, pictures });
    const image = drawn[drawn.length - 1].element as Box;
    const [, screen, footer] = boxesOf(image);
    expect(linesOf(screen)).toHaveLength(1);
    expect(linesOf(screen)[0].props.style).toMatchObject({ borderTop: '2px solid #262626' });
    expect(linesOf(image)).toHaveLength(2);
    expect(linesOf(image)[1]).toEqual(footer);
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
    // 600 tall is 1020 at 1.7; without one line, 560 is 980 at 1.75.
    expect(await chooseFit(1000, 3, heightOf(15))).toEqual({ zoom: 1.75, level: 1, fits: true });
  });

  it('says so when it does not fit with everything it can lose gone', async () => {
    expect(await chooseFit(1000, 2, heightOf(40))).toEqual({ zoom: 1.7, level: 2, fits: false });
  });

  it('checks the real height at a bigger zoom, where the screen is narrower and may be taller', async () => {
    const heightAt = jest.fn(async (zoom: number) => (zoom > 1.75 ? 700 : 520));
    expect(await chooseFit(1000, 0, heightAt)).toEqual({ zoom: 1.75, level: 0, fits: true });
  });
});

describe('the entrance of a screen, frame by frame', () => {
  const screens = buildWrappedScreens(wrappedInput());
  const pictures = {
    logo: LOGO,
    picture: { src: 'data:image/jpeg;base64,foto', kind: 'photo' as const },
  };
  const of = <K extends WrappedScreen['kind']>(kind: K) =>
    screens.find((screen) => screen.kind === kind) as Extract<WrappedScreen, { kind: K }>;
  const prepare = (screen: WrappedScreen, format: 'post' | 'story' = 'story') =>
    prepareWrappedExport({ ...frame, format, screen, pictures });
  const draw = { format: 'story' as const, zoom: 2, width: 468, level: 0, pictures };

  const DRAWN_KEYS = ['border', 'borderTop', 'borderBottom', 'borderLeft', 'backgroundColor'];

  /**
   * What is seen under `node`: every text, every picture and every box with a border or a color
   * that is not inside an unseen box.
   */
  const seen = (node: ReactNode): string[] => {
    if (typeof node === 'string') return node.trim() ? [node] : [];
    if (!isValidElement(node)) return [];
    const { style = {}, children } = (node as Box).props;
    if (style.opacity === 0 || style.color === 'transparent') return [];
    const own =
      node.type !== 'div'
        ? [`<${String(node.type)}>`]
        : DRAWN_KEYS.some((key) => style[key] !== undefined)
          ? ['<box>']
          : [];
    return [...own, ...Children.toArray(children).flatMap(seen)];
  };

  /** Every box under `node`, itself included. */
  const everyBox = (node: Box): Box[] => [node, ...boxesOf(node).flatMap(everyBox)];

  const stepOf = (prepared: Awaited<ReturnType<typeof prepare>>, action: string, nth = 0) =>
    prepared.steps.filter((step) => step.action === action)[nth];

  beforeEach(() => {
    drawn.length = 0;
    endOf = () => 100;
    inkOf = () => null;
  });

  it('are twelve', () => {
    expect(screens).toHaveLength(12);
  });

  // A screen added without pieces to bring in fails here.
  it.each(screens.map((screen) => [screen.kind, screen] as const))(
    'has one for %s: it has pieces and takes some time',
    async (_kind, screen) => {
      expect(entrancePieces(screen, draw).length).toBeGreaterThan(0);
      const { steps, entranceMs } = await prepare(screen);
      expect(steps.length).toBeGreaterThan(0);
      expect(entranceMs).toBeGreaterThan(0);
    },
  );

  it('follows the plan of the page for the pieces as they are drawn, with no command or note', async () => {
    const screen = of('conversaciones');
    const prepared = await prepare(screen);
    const pieces = entrancePieces(screen, { ...draw, zoom: prepared.fit.zoom });
    const plan = planEntrance({ command: null, note: false, pieces });
    // After the last piece, the footer: one more step, which the entrance lasts to the end of.
    const piecesMs = Math.ceil(
      Math.max(plan.total, ...plan.steps.map((step) => step.at + step.duration)),
    );
    expect(prepared.steps).toEqual([
      ...plan.steps,
      { at: piecesMs, duration: FOOTER_FADE_MS, action: 'show', piece: pieces.length },
    ]);
    expect(prepared.steps[0].at).toBe(0);
    expect(prepared.entranceMs).toBe(piecesMs + FOOTER_FADE_MS);
  });

  it('gives the footer ten frames of the video to fade in: a third of a second', () => {
    expect(FOOTER_FADE_MS).toBe(333);
    expect(Math.round((FOOTER_FADE_MS * 30) / 1000)).toBe(10);
  });

  it('takes the pieces from the drawing itself, in reading order', () => {
    const pieces = entrancePieces(of('conversaciones'), draw);
    expect(pieces.map((piece) => (piece.kind === 'text' ? piece.text : '<graphic>'))).toEqual([
      '// conversaciones',
      '10',
      'conversaciones',
      '4',
      'voces',
      '6',
      'días',
      'de febrero a octubre',
      '<graphic>',
      // A sentence in two colors is one piece, like a text with a span inside on the page.
      '',
      'las más concurridas',
      'La más concurrida',
      '4 voces',
    ]);
    // Sizes are the ones of the mobile screen, whatever the zoom: what tells a big number apart.
    expect(pieces[1]).toEqual({ kind: 'text', text: '10', fontSize: 72, plain: true });
    expect(entrancePieces(of('conversaciones'), { ...draw, zoom: 1.75 })).toEqual(pieces);
  });

  it('counts the charts, the photo and the rows of squares as graphics', () => {
    const graphics = (kind: WrappedScreen['kind']) =>
      entrancePieces(of(kind), draw).filter((piece) => piece.kind === 'graphic').length;
    expect(graphics('convocante')).toBe(1);
    expect(graphics('conversaciones')).toBe(1);
    expect(graphics('temas')).toBe(1);
    expect(graphics('links')).toBe(2);
    expect(graphics('repo')).toBe(1);
    expect(graphics('comunidad')).toBe(of('comunidad').blocks.length);
    expect(graphics('consejos')).toBe(1);
    expect(graphics('portada')).toBe(0);
  });

  const cases = screens.flatMap((screen) =>
    EXPORT_FORMAT_NAMES.map((format) => [screen.kind, format, screen] as const),
  );

  it.each(cases)('has none of the pieces of %s at 0, in a %s', async (_kind, format, screen) => {
    const prepared = await prepare(screen, format);
    // Nor the footer: over the background, only the header of a story is there from the start.
    const empty = drawFrame({ ...frame, format }, LOGO, createElement('div', null), 0, 0);
    expect(seen(exportElement(prepared, 0))).toEqual(seen(empty));
    expect(seen(empty)).toEqual(
      format === 'story' ? ['<box>', '<img>', 'programaConNosotros', '// wrapped 2026'] : ['<box>'],
    );
    // And everything is there in the image.
    expect(seen(exportElement(prepared)).length).toBeGreaterThan(seen(empty).length);
  });

  /** The header (of a story), the screen and the footer of a frame. */
  const partsOf = (element: ReactElement, format: 'post' | 'story') => {
    const boxes = boxesOf(element as Box);
    const header = format === 'story' ? boxes[0] : undefined;
    const [screen, footer] = format === 'story' ? boxes.slice(1) : boxes;
    return { header, screen, footer, count: boxes.length };
  };

  it.each(cases)(
    'keeps the footer of %s unseen, in its place, until the last piece is in, in a %s',
    async (_kind, format, screen) => {
      const prepared = await prepare(screen, format);
      const image = partsOf(exportElement(prepared), format);
      const fade = prepared.steps[prepared.steps.length - 1];
      expect(fade.at + fade.duration).toBe(prepared.entranceMs);
      // Every piece has finished by the time the footer starts.
      const pieces = prepared.steps.slice(0, -1);
      expect(Math.max(...pieces.map((step) => step.at + step.duration))).toBeLessThanOrEqual(
        fade.at,
      );
      for (const at of [0, Math.round(fade.at / 2), fade.at]) {
        const frameAt = partsOf(exportElement(prepared, at), format);
        // The whole footer, with its line, as it is in the image but for being unseen.
        expect(frameAt.footer.props.style).toEqual({ ...image.footer.props.style, opacity: 0 });
        expect(frameAt.footer.props.children).toEqual(image.footer.props.children);
        expect(frameAt.count).toBe(image.count);
        // The header of a story is there all along.
        expect(frameAt.header).toEqual(image.header);
      }
      // With the last piece in, the screen is the one of the image: only the footer is missing.
      expect(partsOf(exportElement(prepared, fade.at), format).screen).toEqual(image.screen);
    },
  );

  it.each(cases)(
    'fades the footer of %s in, all of it at once and nothing else moving, in a %s',
    async (_kind, format, screen) => {
      const prepared = await prepare(screen, format);
      const image = partsOf(exportElement(prepared), format);
      const fade = prepared.steps[prepared.steps.length - 1];
      const opacityAt = (at: number) =>
        partsOf(exportElement(prepared, at), format).footer.props.style?.opacity;
      expect(opacityAt(fade.at + FOOTER_FADE_MS / 2)).toBeCloseTo(0.5);
      expect(opacityAt(fade.at + FOOTER_FADE_MS / 4)).toBeCloseTo(0.25);
      // Whole at the end, with nothing said about it, as in the image.
      expect(opacityAt(prepared.entranceMs)).toBeUndefined();
      expect(image.footer.props.style).not.toHaveProperty('opacity');

      const halfway = partsOf(exportElement(prepared, fade.at + FOOTER_FADE_MS / 2), format);
      // One opacity for the whole footer, on its box: nothing inside it has one of its own.
      expect(halfway.footer.props.children).toEqual(image.footer.props.children);
      const { opacity: _opacity, ...style } = halfway.footer.props.style ?? {};
      expect(style).toEqual(image.footer.props.style);
      expect(halfway.screen).toEqual(image.screen);
      expect(halfway.header).toEqual(image.header);
    },
  );

  it('fades in the note and, in a post, which wrapped it is, with the address', async () => {
    const prepared = await prepareWrappedExport({
      ...frame,
      note: NOTE,
      format: 'post',
      screen: of('consejos'),
      pictures,
    });
    const fade = prepared.steps[prepared.steps.length - 1];
    const { footer } = partsOf(exportElement(prepared, fade.at + FOOTER_FADE_MS / 2), 'post');
    expect(footer.props.style).toMatchObject({ opacity: 0.5, borderTop: '2px solid #262626' });
    expect(textsOf(footer)).toEqual([
      'programaconnosotros.com/wrapped/2026',
      '// wrapped 2026',
      '* consejos y opiniones: datos hasta el 2 de octubre',
    ]);
    expect(seen(exportElement(prepared, fade.at))).not.toContain('// wrapped 2026');
  });

  it.each(cases)(
    'ends on the image itself: at its duration %s is drawn as without a time, in a %s',
    async (_kind, format, screen) => {
      const prepared = await prepare(screen, format);
      const image = exportElement(prepared);
      expect(exportElement(prepared, prepared.entranceMs)).toEqual(image);
      // Past the end it stays there.
      expect(exportElement(prepared, 60_000)).toEqual(image);
      // And it is not there from the start.
      expect(exportElement(prepared, 0)).not.toEqual(image);
    },
  );

  it('hands the engine the same picture for the last frame as for the image', async () => {
    const prepared = await prepare(of('opiniones'), 'post');
    drawn.length = 0;
    await drawWrappedExport(prepared);
    await drawWrappedExport(prepared, prepared.entranceMs);
    expect(drawn).toHaveLength(2);
    expect(drawn[1]).toEqual(drawn[0]);
    expect(drawn[0]).toMatchObject({ width: 1080, height: EXPORT_FORMATS.post.height });
  });

  it('fits the screen once: a frame is one picture, with nothing measured again', async () => {
    const prepared = await prepare(of('eventos'), 'post');
    expect(drawn.length).toBeGreaterThan(0);
    drawn.length = 0;
    for (const at of [0, 100, 200, prepared.entranceMs]) await drawWrappedExport(prepared, at);
    expect(drawn).toHaveLength(4);
    expect(drawn.every(({ width, height }) => width === 1080 && height === 1350)).toBe(true);
  });

  it('counts a big number from zero, slowing down, in the room of the final one', async () => {
    const screen = { ...of('conversaciones'), hero: { value: 1415, label: 'conversaciones' } };
    const prepared = await prepare(screen);
    const step = stepOf(prepared, 'count');
    const halfway = exportElement(prepared, step.at + COUNT_MS / 2);
    // 1 - (1 - 0.5)³ of the way: more than half in half the time.
    expect(textsOf(halfway)).toContain('1238');
    expect(textsOf(halfway)).not.toContain('1415');
    const number = everyBox(halfway as Box).find((box) => box.props.children === '1238')!;
    expect(number.props.style?.minWidth).toBeCloseTo(4 * 72 * 0.6 * prepared.fit.zoom);
    expect(textsOf(exportElement(prepared, step.at + COUNT_MS))).toContain('1415');
  });

  it('counts a number with dots keeping them', async () => {
    const screen = {
      ...of('conversaciones'),
      hero: { value: '2.000', label: 'conversaciones' },
    } as unknown as WrappedScreen;
    const prepared = await prepare(screen);
    const step = stepOf(prepared, 'count');
    expect(textsOf(exportElement(prepared, step.at + COUNT_MS / 2))).toContain('1.750');
  });

  it('unveils a graphic top to bottom, with the green line moving as on the page', async () => {
    const prepared = await prepare(of('conversaciones'));
    const step = stepOf(prepared, 'reveal');
    const lineAt = (progress: number) => {
      const element = exportElement(prepared, step.at + progress * SCAN_MS) as Box;
      const boxes = everyBox(element).filter((box) => box.props.style?.position === 'absolute');
      return {
        cover: boxes.find((box) => box.props.style?.backgroundColor === '#000000')?.props.style,
        line: boxes.find((box) => box.props.style?.backgroundColor === '#04f4be')?.props.style,
      };
    };
    // A quarter in: the line is halfway down, ahead of what is unveiled (720/650 of a quarter).
    const quarter = lineAt(0.25);
    expect(quarter.line).toMatchObject({ top: '50%', opacity: 1, height: 2 * prepared.fit.zoom });
    expect(parseFloat(String(quarter.cover?.top))).toBeCloseTo(27.69, 1);
    expect(quarter.cover).toMatchObject({ bottom: -prepared.fit.zoom, left: 0, right: 0 });
    // Three quarters in: the line waits at the bottom, fading.
    const late = lineAt(0.75);
    expect(late.line).toMatchObject({ top: '100%' });
    expect(late.line?.opacity).toBeCloseTo(0.5);
    expect(parseFloat(String(late.cover?.top))).toBeCloseTo(83.08, 1);
    // Past REVEAL_MS the graphic is whole, with the line still fading; at the end, neither.
    expect(lineAt(0.95).cover).toBeUndefined();
    expect(lineAt(0.95).line).toBeDefined();
    expect(lineAt(1)).toEqual({ cover: undefined, line: undefined });
  });

  it('types the headline word by word, over the whole text kept unseen', async () => {
    const prepared = await prepare(of('portada'));
    const step = stepOf(prepared, 'type');
    const headline = of('portada').headline;
    const element = exportElement(prepared, step.at + step.duration / 2) as Box;
    const kept = everyBox(element).find(
      (box) => box.props.style?.color === 'transparent' && box.props.children === headline,
    );
    expect(kept).toBeDefined();
    const shown = Math.floor(headline.length / 2);
    const typed = seen(element).filter((text) => headline.includes(text) && text !== '<box>');
    expect(typed.join(' ')).toBe(headline.slice(0, shown).trim());
    expect(textsOf(exportElement(prepared, step.at + step.duration))).toContain(headline);
  });

  it('brings a box with a border in with the first piece inside it, never empty', async () => {
    const prepared = await prepare(of('opiniones'));
    const pieces = entrancePieces(of('opiniones'), { ...draw, zoom: prepared.fit.zoom });
    const heading = of('opiniones').cards[0].heading;
    const index = pieces.findIndex((piece) => piece.kind === 'text' && piece.text === heading);
    const { at } = prepared.steps.find((step) => step.piece === index)!;
    const cards = (time: number) =>
      everyBox(exportElement(prepared, time) as Box).filter(
        (box) => typeof box.props.style?.border === 'string' && textsOf(box).includes(heading),
      );
    expect(cards(at)[0].props.style?.opacity).toBe(0);
    expect(cards(at + 1)[0].props.style?.opacity).toBeUndefined();
    // Its heading is there; the name under it is still to come.
    expect(seen(cards(at + 1)[0])).toEqual(['<box>', heading]);
  });
});

describe('typedWords', () => {
  it('gives the words typed so far, each with the length of the whole word', () => {
    expect(typedWords('El 2026 de la comunidad', 6)).toEqual({
      words: [
        { word: 'El', length: 2 },
        { word: '202', length: 4 },
      ],
      cursor: 3,
    });
  });

  it('puts the cursor a space after the last word between two words, and first at the start', () => {
    expect(typedWords('El 2026', 3)).toEqual({ words: [{ word: 'El', length: 2 }], cursor: 3 });
    expect(typedWords('El 2026', 2).cursor).toBe(2);
    expect(typedWords('El 2026', 0)).toEqual({ words: [], cursor: 0 });
  });
});
