import { createElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { loadFonts } from '@/lib/og/terminal-card';
import { EXPORT_FORMATS, type ExportFormat } from './export';
import type {
  CharlasScreen,
  CierreScreen,
  ComunidadScreen,
  ConsejosScreen,
  ConvocanteScreen,
  ConversacionesScreen,
  EventosScreen,
  LinksScreen,
  OpinionCardData,
  OpinionesScreen,
  PortadaScreen,
  RankedBar,
  RepoScreen,
  Stat,
  TemasScreen,
  WrappedScreen,
} from './screens';

// A screen of the wrapped as an image for social networks (a post or a story). Each one is the
// mobile screen, enlarged, over a footer with the address. A story has a header too, with the
// logo, the name of the community and which wrapped it is; a post has none, so the screen starts
// at the top margin, and says which wrapped it is in the footer, on the right of the address. The
// screen is drawn as big as it fits, between twice and 1.75 times its size; when it doesn't fit
// even at the smallest, it loses lines from the end (rows of a list, a card) until it does. Its
// height is measured by drawing it, with the same engine that draws the image: a story is
// measured once, unzoomed, and its height at each zoom worked out from that; a post is drawn at
// every zoom it tries, so what it says about fitting is what the image shows. The screen starts
// at the top of its room; only the closing of a post is centered in it, by what is drawn.
//
// Satori (behind next/og) lays out with flexbox only: every box here is a flex container, and a
// sentence in two colors is made of separate pieces.

const GREEN = '#04f4be';
const GREEN_SOFT = 'rgba(4, 244, 190, 0.4)';
const TEXT = '#e5e5e5';
const SOFT = '#b5b5b5';
const DIM = '#8a8a8a';
const LINE = '#262626';

/** Geist Mono is this wide per character, in ems: what a space between two pieces takes. */
const CHAR = 0.6;

const PADDING_X = 72;
const PADDING_Y: Record<ExportFormat, number> = { post: 72, story: 250 };
const FRAME_GAP = 44;
const LOGO_SIZE = 84;
const FOOTER_FONT = 24;
const FOOTER_LINE = 1.2;
const FOOTER_TOP = 28; // its border and the space under it

/** How much the mobile screen is enlarged, from the biggest to the smallest it may be. */
export const ZOOMS = [2, 1.9, 1.85, 1.8, 1.75];
const MEASURE_HEIGHT = 1400;

export type ExportPictures = {
  /** The logo, as a data URL: only the header of a story shows it. */
  logo: string | null;
  /** The cover photo of the biggest event, or its flyer, as a data URL. */
  picture: { src: string; kind: 'photo' | 'flyer' } | null;
};

type Style = CSSProperties & {
  /** Borders of one pixel (of the mobile screen) in this color. */
  bt?: string;
  bb?: string;
  bl?: string;
  ba?: string;
  /** Width of the left border. */
  blw?: number;
  px?: number;
  py?: number;
  /** Lines the text is cut at, with an ellipsis. */
  clamp?: number;
  /** One line, cut with an ellipsis. */
  ellipsis?: boolean;
  bold?: boolean;
};

const LENGTHS = new Set([
  'fontSize',
  'gap',
  'columnGap',
  'rowGap',
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'marginLeft',
  'marginTop',
  'width',
  'height',
  'minWidth',
  'minHeight',
  'top',
  'left',
]);

type Piece = [text: string, style?: Style];

/** The boxes a screen is built with, every length multiplied by `zoom`. */
const makeKit = (zoom: number) => {
  const s = (length: number) => length * zoom;

  const box = (style: Style, ...children: ReactNode[]): ReactElement => {
    const { bt, bb, bl, ba, blw, px, py, clamp, ellipsis, bold, ...rest } = style;
    const out: Record<string, unknown> = { display: 'flex' };
    for (const [key, value] of Object.entries(rest)) {
      out[key] = typeof value === 'number' && LENGTHS.has(key) ? s(value) : value;
    }
    if (px !== undefined) out.paddingLeft = out.paddingRight = s(px);
    if (py !== undefined) out.paddingTop = out.paddingBottom = s(py);
    if (bt) out.borderTop = `${s(1)}px solid ${bt}`;
    if (bb) out.borderBottom = `${s(1)}px solid ${bb}`;
    if (bl) out.borderLeft = `${s(blw ?? 1)}px solid ${bl}`;
    if (ba) out.border = `${s(1)}px solid ${ba}`;
    if (bold) out.fontWeight = 700;
    if (clamp) Object.assign(out, { display: 'block', lineClamp: clamp });
    if (ellipsis) {
      Object.assign(out, {
        display: 'block',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      });
    }
    return createElement(
      'div',
      { style: out },
      ...children.filter((child) => child !== null && child !== false && child !== undefined),
    );
  };

  const col = (style: Style, ...children: ReactNode[]) =>
    box({ flexDirection: 'column', ...style }, ...children);

  const text = (style: Style, content: string | number) => box(style, String(content));

  /** A sentence of pieces in different colors, word by word so it wraps like one text. */
  const words = (style: Style & { fontSize: number }, ...pieces: (Piece | null | false)[]) =>
    box(
      { flexWrap: 'wrap', columnGap: style.fontSize * CHAR, ...style },
      ...pieces.flatMap((piece) => {
        if (!piece) return [];
        const [content, pieceStyle = {}] = piece;
        return content
          .split(/\s+/)
          .filter(Boolean)
          .map((word) => text(pieceStyle, word));
      }),
    );

  const title = (content: string | null) =>
    content ? text({ fontSize: 14, color: GREEN }, content) : null;

  const stat = (
    { value, label }: { value: number | string; label: string },
    size: number,
    { labelSize = 12, gap = 6 }: { labelSize?: number; gap?: number } = {},
  ) =>
    col(
      { gap },
      text({ fontSize: size, bold: true, lineHeight: 1 }, value),
      text({ fontSize: labelSize, color: SOFT }, label),
    );

  /** The headline figure and the smaller ones next to it, bottoms aligned. */
  const statGroup = (
    hero: { value: number | string; label: string },
    size: number,
    others: Stat[],
  ) =>
    box({ alignItems: 'flex-end', gap: 28 }, stat(hero, size), ...others.map((o) => stat(o, 32)));

  const squares = (colors: string[], size: number, gap: number, wrap = false) =>
    box(
      { gap, ...(wrap && { flexWrap: 'wrap' }) },
      ...colors.map((color) => box({ width: size, height: size, backgroundColor: color })),
    );

  /** Horizontal bars, the first in solid green, each as long as its share of the first. */
  const rankBars = (bars: RankedBar[], variant: 'topics' | 'sites') => {
    const max = Math.max(1, ...bars.map(({ value }) => value));
    const topics = variant === 'topics';
    return col(
      { gap: topics ? 9 : 18 },
      ...bars.map(({ label, value }, index) =>
        box(
          { alignItems: 'center', gap: 12, fontSize: topics ? 13 : 12 },
          box(
            {
              width: topics ? 104 : 172,
              flexShrink: 0,
              color: index === 0 ? TEXT : SOFT,
              ellipsis: true,
            },
            label,
          ),
          box(
            { flex: 1, height: 14 },
            box({
              width: `${(value / max) * 100}%`,
              height: '100%',
              backgroundColor: index === 0 ? GREEN : GREEN_SOFT,
            }),
          ),
          box(
            {
              width: topics ? 32 : 28,
              flexShrink: 0,
              justifyContent: 'flex-end',
              color: index === 0 ? TEXT : DIM,
              bold: index === 0,
            },
            String(value),
          ),
        ),
      ),
    );
  };

  return { s, box, col, text, words, title, stat, statGroup, squares, rankBars };
};

type Kit = ReturnType<typeof makeKit>;

/** What a screen is drawn with: the boxes, the width it has (unzoomed) and how much it lost. */
type Draw = {
  kit: Kit;
  format: ExportFormat;
  width: number;
  level: number;
  pictures: ExportPictures;
};

// --- The twelve screens ------------------------------------------------------------------------

const portada = (screen: PortadaScreen, { kit: { col, box, text, title } }: Draw) =>
  col(
    { gap: 32 },
    col(
      { gap: 16 },
      title(screen.title),
      text({ fontSize: 36, bold: true, lineHeight: 1.1 }, screen.headline),
      text({ fontSize: 15, lineHeight: 1.5, color: SOFT }, screen.tagline),
    ),
    col(
      { gap: 6 },
      ...screen.branches.map((branch, index) =>
        box(
          { fontSize: 14, gap: 14 * CHAR },
          text({ color: DIM }, index === screen.branches.length - 1 ? '└──' : '├──'),
          text({}, branch),
        ),
      ),
    ),
  );

const eventos = (screen: EventosScreen, { kit: { col, box, text, title, stat }, level }: Draw) => {
  // Losing lines: first the one that counts the rest, then the rows from the end.
  const more = level === 0 ? screen.more : null;
  const rows = screen.rows.slice(
    0,
    screen.rows.length - Math.max(0, level - (screen.more ? 1 : 0)),
  );
  return col(
    { gap: 22, paddingTop: 8 },
    col(
      { gap: 16 },
      title(screen.title),
      stat(screen.hero, 64, { labelSize: 16, gap: 8 }),
      stat(screen.photos, 32),
    ),
    rows.length > 0 &&
      col(
        {},
        ...rows.map(({ title: name, place, date, photos }) =>
          col(
            { gap: 3, py: 5, bb: LINE },
            box(
              { justifyContent: 'space-between', gap: 12, fontSize: 13 },
              box({ flex: 1, minWidth: 0, ellipsis: true }, name),
              text({ color: DIM, flexShrink: 0 }, date),
            ),
            (place || photos) &&
              box(
                { justifyContent: 'space-between', gap: 12, fontSize: 11, color: DIM },
                box({ flex: 1, minWidth: 0, ellipsis: true }, place ?? ' '),
                photos && text({ color: SOFT, flexShrink: 0 }, photos),
              ),
          ),
        ),
        more && text({ paddingTop: 6, fontSize: 11, color: DIM }, more),
      ),
  );
};

const NAME_SIZES = { xl: 34, lg: 28, md: 24, sm: 20 } as const;
const PICTURE_HEIGHT = 300;
/** What the picture gives up each time the screen has to lose height, and how many times. */
const PICTURE_STEP = 20;
const PICTURE_STEPS = 7;

const convocante = (
  screen: ConvocanteScreen,
  { kit: { s, col, box, text, title, stat }, width, level, pictures }: Draw,
) =>
  col(
    { gap: 22, paddingTop: 8 },
    col(
      { gap: 14 },
      title(screen.title),
      text({ fontSize: 16, color: SOFT }, screen.subtitle),
      text({ fontSize: NAME_SIZES[screen.nameSize], bold: true, lineHeight: 1.1 }, screen.name),
      text({ fontSize: 13, color: DIM }, screen.meta),
      box({ gap: 32 }, ...screen.stats.map((item) => stat(item, 48))),
    ),
    // The photo fills its place; the flyer is shown whole, whatever its shape.
    pictures.picture &&
      createElement('img', {
        src: pictures.picture.src,
        width: s(width),
        height: s(PICTURE_HEIGHT - level * PICTURE_STEP),
        style: { objectFit: pictures.picture.kind === 'photo' ? 'cover' : 'contain' },
      }),
  );

const charlas = (
  screen: CharlasScreen,
  { kit: { col, box, text, title, statGroup }, level }: Draw,
) => {
  const more = level === 0 ? screen.more : null;
  let left =
    screen.groups.reduce((count, group) => count + group.talks.length, 0) -
    Math.max(0, level - (screen.more ? 1 : 0));
  const groups = screen.groups.flatMap((group) => {
    const talks = group.talks.slice(0, Math.max(0, left));
    left -= group.talks.length;
    return talks.length > 0 ? [{ ...group, talks }] : [];
  });
  return col(
    { gap: 20, paddingTop: 8 },
    col({ gap: 14 }, title(screen.title), statGroup(screen.hero, 64, screen.stats)),
    groups.length > 0 &&
      col(
        { gap: 16 },
        ...groups.map((group) =>
          col(
            { gap: 8 },
            box(
              { justifyContent: 'space-between', gap: 12, fontSize: 12 },
              box({ flex: 1, minWidth: 0, color: GREEN }, group.title),
              text({ color: DIM, flexShrink: 0 }, group.date),
            ),
            col(
              { gap: 8 },
              ...group.talks.map((talk) =>
                col(
                  { gap: 2, paddingLeft: 12, bl: LINE },
                  box({ fontSize: 13, lineHeight: 1.35, clamp: 3 }, talk.title),
                  text({ fontSize: 11, color: DIM }, talk.speakers),
                ),
              ),
            ),
          ),
        ),
        more && text({ fontSize: 11, color: DIM }, more),
      ),
  );
};

const BAR_HEIGHT = 110;

const conversaciones = (
  screen: ConversacionesScreen,
  { kit: { col, box, text, words, title, statGroup }, level }: Draw,
) => {
  const busiest = screen.busiest.slice(0, Math.max(0, screen.busiest.length - level));
  const max = Math.max(1, ...(screen.chart?.bars ?? []).map(({ value }) => value));
  return col(
    { gap: 28, paddingTop: 8 },
    col(
      { gap: 14 },
      title(screen.title),
      statGroup(screen.hero, 72, screen.stats),
      screen.range && text({ fontSize: 12, color: DIM }, screen.range),
    ),
    col(
      { gap: 20 },
      screen.chart &&
        col(
          { gap: 16 },
          box(
            { alignItems: 'flex-end', gap: 6, height: 160, fontSize: 11 },
            ...screen.chart.bars.map(({ label, value, peak }) =>
              col(
                {
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 6,
                  height: '100%',
                },
                value > 0 && text({ color: peak ? TEXT : DIM, bold: peak }, value),
                value > 0 &&
                  box({
                    width: '100%',
                    height: (value / max) * BAR_HEIGHT,
                    backgroundColor: peak ? GREEN : GREEN_SOFT,
                  }),
                text({ color: DIM }, label),
              ),
            ),
          ),
          screen.peak &&
            words(
              { fontSize: 12, color: SOFT },
              ['pico:'],
              [`${screen.peak.month}, ${screen.peak.count}`, { color: GREEN, bold: true }],
            ),
        ),
      busiest.length > 0 &&
        col(
          { gap: 6 },
          text({ fontSize: 12, color: SOFT }, screen.busiestHeading),
          col(
            {},
            ...busiest.map(({ title: name, voices }) =>
              box(
                { justifyContent: 'space-between', gap: 16, py: 7, bb: LINE, fontSize: 12 },
                box({ flex: 1, minWidth: 0, lineHeight: 1.35, clamp: 2 }, name),
                text({ color: DIM, flexShrink: 0, lineHeight: 1.35 }, voices),
              ),
            ),
          ),
        ),
    ),
  );
};

const temas = (
  screen: TemasScreen,
  { kit: { col, box, text, title, stat, statGroup, rankBars }, level }: Draw,
) => {
  const { hero, stats, chart, comparison } = screen;
  // Losing blocks: first the two tops, then the comparison between years.
  const tops = level === 0 ? screen.tops : null;
  const figure = (value: string, label: string, color: string, labelColor: string) =>
    col(
      { gap: 6 },
      text({ fontSize: 48, bold: true, lineHeight: 1, color }, value),
      text({ fontSize: 12, color: labelColor }, label),
    );
  return col(
    { gap: 28, paddingTop: 8 },
    col(
      { gap: 14 },
      title(screen.title),
      hero
        ? statGroup(hero, 80, stats)
        : box({ alignItems: 'flex-end', gap: 28 }, ...stats.map((item) => stat(item, 32))),
    ),
    col(
      { gap: 20 },
      chart && rankBars(chart.bars, 'topics'),
      comparison &&
        level < 2 &&
        col(
          { gap: 10 },
          text({ fontSize: 13, color: SOFT }, comparison.heading),
          box(
            { alignItems: 'flex-end', gap: 16 },
            figure(comparison.from.value, comparison.from.label, DIM, DIM),
            text({ fontSize: 24, color: DIM, lineHeight: 1.2 }, '→'),
            figure(comparison.to.value, comparison.to.label, GREEN, SOFT),
          ),
        ),
      tops &&
        box(
          { gap: 20 },
          ...[tops.previous, tops.current].map(
            (top, column) =>
              top &&
              col(
                { gap: 6, flex: 1, minWidth: 0 },
                text({ fontSize: 12, color: SOFT }, top.heading),
                col(
                  {},
                  ...top.rows.map(({ label, value }, index) =>
                    box(
                      { justifyContent: 'space-between', gap: 12, py: 6, bb: LINE, fontSize: 13 },
                      text({ color: column === 1 && index === 0 ? GREEN : TEXT }, label),
                      text({ color: DIM }, value),
                    ),
                  ),
                ),
              ),
          ),
        ),
    ),
  );
};

const opiniones = (
  screen: OpinionesScreen,
  { kit: { col, box, text, words, title, statGroup, squares }, level }: Draw,
) => {
  const cards = screen.cards.slice(0, Math.max(1, screen.cards.length - level));
  const card = ({ heading, name, detail, rows }: OpinionCardData) =>
    col(
      { gap: 8, ba: LINE, padding: 14 },
      text({ fontSize: 12, color: GREEN }, heading),
      text({ fontSize: 22, bold: true, lineHeight: 1.1 }, name),
      text({ fontSize: 12, color: DIM }, detail),
      col(
        { gap: 6 },
        ...rows.map((row) =>
          box(
            { alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 12 },
            text({ color: SOFT }, row.name),
            squares(row.colors, 12, 3),
          ),
        ),
      ),
    );
  return col(
    { gap: 24, paddingTop: 8 },
    col(
      { gap: 14 },
      title(screen.title),
      statGroup(screen.hero, 72, screen.stats),
      screen.stance &&
        col(
          { gap: 8 },
          box(
            { height: 12, gap: 2 },
            ...screen.stance.parts.map(({ value, color }) =>
              box({ flexGrow: value, flexShrink: 1, flexBasis: 0, backgroundColor: color }),
            ),
          ),
          box(
            { gap: 20, fontSize: 12, color: SOFT },
            ...screen.stance.parts.map(({ value, label }) =>
              box(
                { gap: 12 * CHAR, flexShrink: 0, whiteSpace: 'nowrap' },
                text({ color: TEXT, bold: true }, value),
                text({}, label),
              ),
            ),
          ),
        ),
    ),
    (screen.cards.length > 0 || screen.newThisYear) &&
      col(
        { gap: 12 },
        ...(screen.cards.length > 0 ? cards.map(card) : []),
        screen.newThisYear &&
          words(
            { fontSize: 12, color: SOFT },
            ['nuevas este año:', { color: GREEN, bold: true }],
            [screen.newThisYear],
          ),
        screen.legend.length > 0 &&
          box(
            { gap: 16, fontSize: 11, color: SOFT },
            ...screen.legend.map(({ label, color }) =>
              box(
                { alignItems: 'center', gap: 6 },
                box({ width: 10, height: 10, backgroundColor: color }),
                text({}, label),
              ),
            ),
          ),
      ),
  );
};

const LINE_WIDTH = 500;

/** The line of figures by month (one point each), the peak marked with its figure. */
const monthLine = (
  { values, labels, peakIndex }: NonNullable<LinksScreen['monthly']>,
  height: number,
  { kit: { s, col, box, text }, width }: Draw,
) => {
  const max = Math.max(1, ...values);
  const step = Math.max(1, values.length - 1);
  const points = values.map((value, index) => ({
    x: (index * LINE_WIDTH) / step,
    y: height - (value / max) * (height - 12),
    value,
  }));
  const line = points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const peak = points[peakIndex];
  // The line is 6 px in from each side, like the mobile screen's; the margin is part of the
  // drawing, so the points at the ends are whole.
  const EDGE = 6;
  const scale = (width - EDGE * 2) / LINE_WIDTH;
  const margin = EDGE / scale;
  const LABEL = 60;
  return col(
    {},
    box(
      { position: 'relative' },
      createElement(
        'svg',
        {
          viewBox: `${-margin} -18 ${LINE_WIDTH + margin * 2} ${height + 18 + margin}`,
          width: s(width),
          height: s((height + 18 + margin) * scale),
        },
        createElement('polygon', {
          points: `0,${height} ${line} ${LINE_WIDTH},${height}`,
          fill: 'rgba(4, 244, 190, 0.12)',
        }),
        createElement('polyline', { points: line, fill: 'none', stroke: GREEN, strokeWidth: 2 }),
        ...points.map(({ x, y }, index) =>
          createElement('circle', {
            key: index,
            cx: x,
            cy: y,
            r: index === peakIndex ? 5 : 3,
            fill: index === peakIndex ? GREEN : '#0a8f73',
          }),
        ),
      ),
      // The figure of the peak, over it (satori draws no text inside an svg).
      box(
        {
          position: 'absolute',
          top: 0,
          left: EDGE + peak.x * scale - LABEL / 2,
          width: LABEL,
          justifyContent: 'center',
          fontSize: 12 * scale,
          lineHeight: 1,
          bold: true,
          color: GREEN,
        },
        String(peak.value),
      ),
    ),
    box(
      { justifyContent: 'space-between', px: 6, paddingTop: 2, fontSize: 11 },
      ...labels.map((label, index) =>
        box(
          { width: 12, justifyContent: 'center', color: index === peakIndex ? TEXT : DIM },
          text({}, label),
        ),
      ),
    ),
  );
};

const links = (screen: LinksScreen, draw: Draw) => {
  const { col, box, text, words, title, statGroup, rankBars } = draw.kit;
  // Losing height: first a lower chart, then the chart goes.
  const monthly = draw.level < 2 ? screen.monthly : null;
  return col(
    { gap: 34, paddingTop: 8 },
    col(
      { gap: 14 },
      title(screen.title),
      statGroup(screen.hero, 72, screen.stats),
      screen.summary &&
        words(
          { fontSize: 12, color: SOFT },
          [screen.summary.count, { color: GREEN, bold: true }],
          [screen.summary.rest],
        ),
    ),
    screen.sites && rankBars(screen.sites.bars, 'sites'),
    monthly &&
      col(
        { gap: 14, bt: LINE, paddingTop: 18 },
        box(
          { justifyContent: 'space-between', fontSize: 12, color: SOFT },
          text({}, 'links por mes'),
          words({ fontSize: 12 }, ['pico:'], [monthly.peakMonth, { color: GREEN, bold: true }]),
        ),
        monthLine(monthly, draw.level === 0 ? 120 : 64, draw),
      ),
  );
};

const consejos = (
  screen: ConsejosScreen,
  { kit: { col, box, text, words, title, statGroup, squares }, level }: Draw,
) => {
  const { ofTen } = screen;
  const fortunes = screen.fortunes.slice(0, Math.max(0, screen.fortunes.length - level));
  return col(
    { gap: 15 },
    col(
      { gap: 14 },
      title(screen.title),
      statGroup(screen.hero, 72, screen.stats),
      text({ fontSize: 12, color: DIM }, screen.origin),
    ),
    (ofTen || fortunes.length > 0) &&
      col(
        { gap: 16 },
        ofTen &&
          col(
            { gap: 8 },
            words(
              { fontSize: 40, bold: true, lineHeight: 1.05 },
              [String(ofTen.value), { color: GREEN }],
              ['de cada'],
              ['10', { color: GREEN }],
            ),
            text({ fontSize: 13, color: SOFT, lineHeight: 1.4 }, ofTen.label),
          ),
        ofTen &&
          squares(
            Array.from({ length: 10 }, (_, index) => (index < ofTen.value ? GREEN : LINE)),
            28,
            5,
          ),
        ofTen &&
          box(
            { alignItems: 'stretch', gap: 6 },
            ...ofTen.boxes.map(({ value, label }, index) => {
              const last = index === ofTen.boxes.length - 1;
              return col(
                { gap: 6, flex: 1, minWidth: 0, ba: last ? GREEN_SOFT : LINE, px: 8, py: 10 },
                text(
                  { fontSize: 26, bold: true, lineHeight: 1, color: last ? GREEN : TEXT },
                  value,
                ),
                text({ fontSize: 11, color: SOFT, lineHeight: 1.35 }, label),
              );
            }),
          ),
        fortunes.length > 0 &&
          col(
            { gap: 10 },
            ...fortunes.map(({ hash, content, author, auto }) =>
              col(
                {
                  gap: 8,
                  ba: 'rgba(4, 244, 190, 0.35)',
                  backgroundColor: 'rgba(4, 244, 190, 0.04)',
                  padding: 12,
                },
                box(
                  { justifyContent: 'space-between', fontSize: 11 },
                  text({ color: '#0a8f73' }, '$ fortune --consejos'),
                  text({ color: 'rgba(4, 244, 190, 0.7)' }, `#${hash}`),
                ),
                box({ fontSize: 12, lineHeight: 1.5, color: TEXT, clamp: 5 }, `“${content}”`),
                words(
                  { fontSize: 11, color: DIM },
                  ['—'],
                  [`@${author}`, { color: GREEN }],
                  auto && ['[auto]', { color: '#0a8f73', marginLeft: 6 }],
                ),
              ),
            ),
          ),
      ),
  );
};

const PEOPLE_SIZES = [96, 64, 44];

const comunidad = (
  screen: ComunidadScreen,
  { kit: { col, box, text, title, statGroup, squares } }: Draw,
) =>
  col(
    { gap: 28, paddingTop: 8 },
    col({ gap: 14 }, title(screen.title), statGroup(screen.hero, 72, screen.stats)),
    col(
      { gap: 12 },
      text({ fontSize: 12, color: SOFT }, screen.heading),
      col(
        {},
        ...screen.blocks.map(({ value, label, featured }, index) =>
          col(
            { gap: 8, py: 12, bt: LINE },
            box(
              { alignItems: 'baseline', gap: 14 },
              text(
                {
                  fontSize: PEOPLE_SIZES[index] ?? 44,
                  bold: true,
                  lineHeight: 0.95,
                  color: featured ? GREEN : TEXT,
                },
                value,
              ),
              box({ flex: 1, minWidth: 0, fontSize: 13, color: SOFT, lineHeight: 1.3 }, label),
            ),
            squares(
              Array.from({ length: value }, () => 'rgba(4, 244, 190, 0.55)'),
              6,
              2,
              true,
            ),
          ),
        ),
      ),
    ),
  );

const WEEK_HEIGHT = 110;

const repo = (screen: RepoScreen, { kit: { col, box, text, title, statGroup } }: Draw) => {
  const max = Math.max(1, ...(screen.weekly?.values ?? []));
  return col(
    { gap: 28, paddingTop: 8 },
    col({ gap: 14 }, title(screen.title), statGroup(screen.hero, 72, screen.stats)),
    col(
      { gap: 14 },
      screen.weekly && text({ fontSize: 12, color: SOFT }, screen.weekly.heading),
      screen.weekly &&
        box(
          { alignItems: 'flex-end', gap: 2, height: WEEK_HEIGHT },
          ...screen.weekly.values.map((value) =>
            box({
              flex: 1,
              height: Math.max(1, (value / max) * WEEK_HEIGHT),
              backgroundColor: value > 0 ? GREEN : LINE,
            }),
          ),
        ),
      col(
        { gap: 14 },
        ...screen.rows.map(({ value, label }) =>
          box(
            { alignItems: 'baseline', gap: 14, bl: GREEN, blw: 2, py: 4, paddingLeft: 14 },
            text({ fontSize: 30, bold: true, lineHeight: 1, minWidth: 86 }, value),
            text({ fontSize: 13, color: GREEN }, label),
          ),
        ),
      ),
      screen.codeLine && text({ fontSize: 12, color: SOFT }, screen.codeLine),
    ),
  );
};

const cierre = (screen: CierreScreen, { kit: { col, box, text, words }, format }: Draw) =>
  col(
    { gap: 22, paddingTop: 8 },
    col(
      { gap: 12 },
      text({ fontSize: 96, bold: true, lineHeight: 0.9, color: GREEN }, screen.year),
      text({ fontSize: 16, bold: true }, screen.name),
      screen.theme &&
        words(
          { fontSize: 13, color: SOFT },
          ['tema del año:'],
          [screen.theme, { color: GREEN, bold: true }],
        ),
    ),
    col(
      { gap: 22 },
      col(
        { gap: 12 },
        ...screen.grid.map(({ value, label }) =>
          box(
            { alignItems: 'baseline', gap: 10 },
            text({ fontSize: 26, bold: true, lineHeight: 1, minWidth: 56 }, value),
            text({ fontSize: 12, color: SOFT }, label),
          ),
        ),
      ),
      // The line that closes the list. A post has the one of its footer right under it, and
      // two lines there are one too many.
      format !== 'post' && box({ bt: LINE, height: 1 }),
    ),
  );

export const drawScreen = (screen: WrappedScreen, draw: Draw): ReactElement => {
  switch (screen.kind) {
    case 'portada':
      return portada(screen, draw);
    case 'eventos':
      return eventos(screen, draw);
    case 'convocante':
      return convocante(screen, draw);
    case 'charlas':
      return charlas(screen, draw);
    case 'conversaciones':
      return conversaciones(screen, draw);
    case 'temas':
      return temas(screen, draw);
    case 'opiniones':
      return opiniones(screen, draw);
    case 'links':
      return links(screen, draw);
    case 'consejos':
      return consejos(screen, draw);
    case 'comunidad':
      return comunidad(screen, draw);
    case 'repo':
      return repo(screen, draw);
    case 'cierre':
      return cierre(screen, draw);
  }
};

/** How many times a screen can lose a line or a block before there is nothing left to lose. */
export const dropLevels = (screen: WrappedScreen): number => {
  switch (screen.kind) {
    case 'eventos':
      return (screen.more ? 1 : 0) + Math.max(0, screen.rows.length - 1);
    case 'convocante':
      return screen.photoUrl || screen.flyerUrl ? PICTURE_STEPS : 0;
    case 'charlas': {
      const talks = screen.groups.reduce((count, group) => count + group.talks.length, 0);
      return (screen.more ? 1 : 0) + Math.max(0, talks - 1);
    }
    case 'conversaciones':
      return Math.max(0, screen.busiest.length - 1);
    case 'temas':
      return (screen.tops ? 1 : 0) + (screen.comparison ? 1 : 0);
    case 'opiniones':
      return Math.max(0, screen.cards.length - 1);
    case 'links':
      return screen.monthly ? 2 : 0;
    case 'consejos':
      return screen.fortunes.length;
    default:
      return 0;
  }
};

// --- The frame ---------------------------------------------------------------------------------

/** `text` in lines of at most `chars` characters, broken between words. */
export const wrapText = (text: string, chars: number): string[] => {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= chars) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
};

/** The note of the footer: the one of the screen, without its prompt, behind an asterisk. */
export const footerNote = (note: string | null) => (note ? `* ${note.replace(/^>\s*/, '')}` : null);

type Frame = {
  format: ExportFormat;
  /** `programaConNosotros`, next to the logo, in the header of a story. */
  name: string;
  /** `// wrapped 2026`, on the right of the header of a story or of the footer of a post. */
  brand: string;
  /** `programaconnosotros.com/wrapped/2026`. */
  address: string;
  note: string | null;
};

const contentWidth = EXPORT_FORMATS.post.width - PADDING_X * 2;

/** The least space between the address and what the footer has on its right. */
const FOOTER_GAP = 12;

/**
 * The lines of the note of the footer. In a story it is on the right of the address, in the
 * width the address leaves; in a post it is under the address, with the whole width for itself.
 */
export const noteLines = ({ format, address, note }: Frame) => {
  const text = footerNote(note);
  if (!text) return [];
  if (!EXPORT_FORMATS[format].header) {
    return wrapText(text, Math.floor(contentWidth / (FOOTER_FONT * CHAR)));
  }
  const room = contentWidth - address.length * FOOTER_FONT * CHAR - FOOTER_GAP;
  const chars = Math.max(12, Math.floor(room / (FOOTER_FONT * CHAR)));
  if (text.length <= chars) return [text];
  // What the note is about (`consejos:`) goes on a line of its own, before the date.
  const colon = text.indexOf(': ');
  if (colon >= 0) {
    return [text.slice(0, colon + 1), text.slice(colon + 2)].flatMap((part) =>
      wrapText(part, chars),
    );
  }
  // Two lines of about the same length, instead of a full one and a word left alone.
  const lines = wrapText(text, chars);
  const even = wrapText(text, Math.ceil((text.length + 1) / 2));
  return lines.length === 2 && even.length === 2 ? even : lines;
};

/**
 * The height the screen has for itself: between the header and the footer in a story, between
 * the top margin and the footer in a post.
 */
export const roomFor = (frame: Frame) => {
  const { height, header } = EXPORT_FORMATS[frame.format];
  const notes = noteLines(frame).length;
  // The note of a story shares its lines with the address; the one of a post goes under it.
  const lines = header ? Math.max(1, notes) : 1 + notes;
  const footer = FOOTER_TOP + lines * FOOTER_FONT * FOOTER_LINE;
  const top = header ? LOGO_SIZE + FRAME_GAP : 0;
  return height - PADDING_Y[frame.format] * 2 - top - FRAME_GAP - footer;
};

/** The image: the screen in its frame, `top` pixels down from the start of its room. */
export const drawFrame = (frame: Frame, logo: string | null, body: ReactElement, top = 0) => {
  const { box, col, text } = makeKit(1);
  const { width, height, header } = EXPORT_FORMATS[frame.format];
  const footer: Style = {
    flexShrink: 0,
    borderTop: `2px solid ${LINE}`,
    paddingTop: FOOTER_TOP - 2,
    fontSize: FOOTER_FONT,
    lineHeight: FOOTER_LINE,
    color: DIM,
  };
  const notes = noteLines(frame).map((line) => text({ whiteSpace: 'nowrap' }, line));
  return col(
    {
      width,
      height,
      paddingTop: PADDING_Y[frame.format],
      paddingBottom: PADDING_Y[frame.format],
      paddingLeft: PADDING_X,
      paddingRight: PADDING_X,
      gap: FRAME_GAP,
      backgroundColor: '#000000',
      color: TEXT,
      fontFamily: 'Geist Mono',
    },
    header &&
      box(
        { alignItems: 'center', justifyContent: 'space-between', height: LOGO_SIZE, flexShrink: 0 },
        box(
          { alignItems: 'center', gap: 22 },
          logo && createElement('img', { src: logo, width: LOGO_SIZE, height: LOGO_SIZE }),
          text({ fontSize: 30, bold: true }, frame.name),
        ),
        text({ fontSize: 28, color: GREEN }, frame.brand),
      ),
    col({ flex: 1, overflow: 'hidden', ...(top > 0 && { paddingTop: top }) }, body),
    header
      ? box(
          { ...footer, justifyContent: 'space-between', alignItems: 'center', gap: FOOTER_GAP },
          text({ flexShrink: 0 }, frame.address),
          col({ alignItems: 'flex-end', flexShrink: 0 }, ...notes),
        )
      : col(
          footer,
          box(
            { justifyContent: 'space-between', gap: FOOTER_GAP },
            text({ flexShrink: 0 }, frame.address),
            text({ flexShrink: 0, color: GREEN }, frame.brand),
          ),
          ...notes,
        ),
  );
};

// --- Fitting and rendering ---------------------------------------------------------------------

const fonts = async () => {
  const { regular, bold } = await loadFonts();
  return [
    { name: 'Geist Mono', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Geist Mono', data: bold, weight: 700 as const, style: 'normal' as const },
  ];
};

const toPng = async (element: ReactElement, width: number, height: number) =>
  Buffer.from(
    await new ImageResponse(element, { width, height, fonts: await fonts() }).arrayBuffer(),
  );

/** A screen drawn by itself, to look at where it starts and ends. */
type Alone = Omit<Draw, 'kit'> & { zoom: number; rows: number };

/**
 * The pixels of a screen drawn alone over black at `zoom`, `width` wide, in a picture of `rows`
 * rows, with `after` under it.
 */
const drawAlone = async (
  screen: WrappedScreen,
  { zoom, width, rows, ...draw }: Alone,
  after?: ReactElement,
) => {
  const png = await toPng(
    makeKit(1).col(
      { width, backgroundColor: '#000000', color: TEXT, fontFamily: 'Geist Mono' },
      drawScreen(screen, { ...draw, kit: makeKit(zoom), width: width / zoom }),
      after,
    ),
    Math.ceil(width),
    rows,
  );
  return sharp(png).raw().toBuffer({ resolveWithObject: true });
};

/**
 * The row where a screen ends: it is drawn over a line of another color, and the line is looked
 * for in the picture. Null when the screen is taller than the picture.
 */
const endRow = async (screen: WrappedScreen, alone: Alone) => {
  const { data, info } = await drawAlone(
    screen,
    alone,
    makeKit(1).box({ width: 4, height: 2, flexShrink: 0, backgroundColor: '#ff00ff' }),
  );
  for (let row = 0; row < info.height; row++) {
    const at = row * info.width * info.channels;
    if (data[at] > 200 && data[at + 1] < 60 && data[at + 2] > 200) return row;
  }
  return null;
};

/** The first and the last row with something drawn of a screen; null when it draws nothing. */
const drawnRows = async (screen: WrappedScreen, alone: Alone) => {
  const { data, info } = await drawAlone(screen, alone);
  const drawn = (row: number) => {
    const from = row * info.width * info.channels;
    for (let at = from; at < from + info.width * info.channels; at += info.channels) {
      if (data[at] + data[at + 1] + data[at + 2] > 60) return true;
    }
    return false;
  };
  let first = 0;
  while (first < info.height && !drawn(first)) first++;
  if (first === info.height) return null;
  let last = info.height - 1;
  while (!drawn(last)) last--;
  return { first, last };
};

/** How tall the screen is, unzoomed, when it is `width` wide. */
const measure = async (screen: WrappedScreen, draw: Omit<Draw, 'kit'>) =>
  (await endRow(screen, { ...draw, zoom: 1, rows: MEASURE_HEIGHT })) ?? MEASURE_HEIGHT;

/**
 * Whether the screen fits in `room` drawn at `zoom`, as it will be in the image: the picture it
 * is drawn in is as tall as the room, so the screen fits when its end is in the picture.
 */
const fitsDrawn = async (
  screen: WrappedScreen,
  room: number,
  draw: Omit<Draw, 'kit' | 'width'> & { zoom: number },
) => (await endRow(screen, { ...draw, width: contentWidth, rows: Math.floor(room) + 1 })) !== null;

/**
 * How far down a screen starts to be centered in `room`: what is centered is what is drawn, so
 * the space over the first thing drawn and under the last is the same, whatever margins and line
 * heights the screen has at its ends.
 */
const centeredTop = async (
  screen: WrappedScreen,
  room: number,
  draw: Omit<Draw, 'kit' | 'width'> & { zoom: number },
) => {
  const rows = await drawnRows(screen, {
    ...draw,
    width: contentWidth,
    rows: Math.floor(room) + 1,
  });
  if (!rows) return 0;
  return Math.max(0, (room - (rows.last - rows.first + 1)) / 2 - rows.first);
};

export type ExportFit = {
  zoom: number;
  /** How many lines or blocks the screen lost to fit; 0 is whole. */
  level: number;
  /** False when it doesn't fit even at the smallest and with everything it can lose gone. */
  fits: boolean;
};

/**
 * The biggest zoom a screen fits at in `room`, and what it has to lose for that, if anything.
 * `heightAt` says how tall it is, unzoomed, at a zoom and having lost `level` lines.
 */
export const chooseFit = async (
  room: number,
  levels: number,
  heightAt: (_zoom: number, _level: number) => Promise<number>,
): Promise<ExportFit> => {
  const smallest = ZOOMS[ZOOMS.length - 1];

  // At twice its size the screen is at its narrowest, so at its tallest: a zoom that leaves
  // room for that height leaves room for the real one.
  const narrow = await heightAt(ZOOMS[0], 0);
  const easy = ZOOMS.find((zoom) => narrow * zoom <= room);
  if (easy) return { zoom: easy, level: 0, fits: true };

  for (let level = 0; level <= levels; level++) {
    const wide = await heightAt(smallest, level);
    if (wide * smallest > room) continue;
    // It fits at the smallest: see whether what it lost lets it be bigger.
    for (const zoom of ZOOMS.slice(0, -1)) {
      if (wide * zoom > room) continue;
      if ((await heightAt(zoom, level)) * zoom <= room) return { zoom, level, fits: true };
    }
    return { zoom: smallest, level, fits: true };
  }
  return { zoom: smallest, level: levels, fits: false };
};

/**
 * The biggest zoom a screen fits at, and what it has to lose for that, asking `fitsAt` about
 * every zoom: nothing is worked out from another zoom, because a screen is not always at its
 * tallest when it is at its narrowest (a chart that grows with the width makes it taller when
 * it is wider). Like `chooseFit`, it makes the screen smaller before taking anything from it.
 */
export const chooseDrawnFit = async (
  levels: number,
  fitsAt: (_zoom: number, _level: number) => Promise<boolean>,
): Promise<ExportFit> => {
  for (let level = 0; level <= levels; level++) {
    for (const zoom of ZOOMS) {
      if (await fitsAt(zoom, level)) return { zoom, level, fits: true };
    }
  }
  return { zoom: ZOOMS[ZOOMS.length - 1], level: levels, fits: false };
};

/** The image of `screen` in `format`, as a PNG, and how the screen was fitted into it. */
export async function renderWrappedExport({
  screen,
  pictures,
  ...frame
}: Frame & { screen: WrappedScreen; pictures: ExportPictures }): Promise<{
  png: Buffer;
  fit: ExportFit;
}> {
  const { format } = frame;
  const room = roomFor(frame);
  const { width, height, header } = EXPORT_FORMATS[format];
  // A story keeps the fit worked out from its unzoomed height; a post is drawn at each zoom.
  const fit = header
    ? await chooseFit(room, dropLevels(screen), (zoom, level) =>
        measure(screen, { format, width: contentWidth / zoom, level, pictures }),
      )
    : await chooseDrawnFit(dropLevels(screen), (zoom, level) =>
        fitsDrawn(screen, room, { format, zoom, level, pictures }),
      );
  const body = drawScreen(screen, {
    kit: makeKit(fit.zoom),
    format,
    width: contentWidth / fit.zoom,
    level: fit.level,
    pictures,
  });
  // The closing of a post is short and has the room to itself: centered, instead of at the top.
  const top =
    format === 'post' && screen.kind === 'cierre'
      ? await centeredTop(screen, room, { format, zoom: fit.zoom, level: fit.level, pictures })
      : 0;
  return { png: await toPng(drawFrame(frame, pictures.logo, body, top), width, height), fit };
}
