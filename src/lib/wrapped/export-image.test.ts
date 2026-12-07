/**
 * @jest-environment node
 */
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import sharp from 'sharp';
import {
  chooseDrawnFit,
  chooseFit,
  drawFrame,
  dropLevels,
  footerNote,
  noteLines,
  renderWrappedExport,
  roomFor,
  wrapText,
} from './export-image';
import type { CierreScreen, EventosScreen, LinksScreen, PortadaScreen } from './screens';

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
    const fitsAt = fitting('1.75@0');
    expect(await chooseDrawnFit(3, fitsAt)).toEqual({ zoom: 1.75, level: 0, fits: true });
    expect(fitsAt.mock.calls).toEqual([
      [2, 0],
      [1.9, 0],
      [1.85, 0],
      [1.8, 0],
      [1.75, 0],
    ]);
  });

  it('makes a screen smaller before taking anything from it, then as big as what it lost allows', async () => {
    expect(await chooseDrawnFit(3, fitting('1.75@0', '2@1'))).toEqual({
      zoom: 1.75,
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
    expect(await chooseDrawnFit(2, fitsAt)).toEqual({ zoom: 1.75, level: 2, fits: false });
    expect(fitsAt).toHaveBeenCalledTimes(15);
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
    expect(fit).toEqual({ zoom: 1.75, level: 0, fits: false });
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
