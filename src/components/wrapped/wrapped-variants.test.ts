import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Which design a window gets, and the least size each design is drawn at, are said once: in the
// canvas of the wrapped and its variants, in globals.css. These tests keep the canvas and the
// variants telling the same story and keep the components from having a limit of their own.

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
const source = (file: string) =>
  readFileSync(join(process.cwd(), 'src/components/wrapped', file), 'utf8');
const components = ['wrapped-story.tsx', 'wrapped-screens.tsx', 'wrapped-parts.tsx'].map(source);

/** The container queries of a custom variant, as written. */
const queries = (variant: string) => {
  const start = css.indexOf(`@custom-variant ${variant} {`);
  if (start < 0) throw new Error(`no ${variant} variant`);
  const end = css.indexOf('\n}', start);
  return [...css.slice(start, end).matchAll(/@container wrapped ([^{]+) \{/g)].map(
    (match) => match[1],
  );
};

const px = (pattern: RegExp, text: string) => Number(pattern.exec(text)?.[1]);

/** Where the large design starts, and where it is the one it always was. */
const from = px(/^\(width >= (\d+)px\)$/, queries('wide')[0]);
const full = px(/^\(width >= (\d+)px\)$/, queries('full')[0]);

describe('the variants of the wrapped', () => {
  it('start the large design below where it is the full one', () => {
    expect(queries('wide')).toHaveLength(1);
    expect(queries('full')).toHaveLength(1);
    expect(from).toBeGreaterThan(0);
    expect(full).toBeGreaterThan(from);
  });

  it('keep snug and short between the start of the large design and the full one', () => {
    expect(queries('snug')).toEqual([`(${from}px <= width < ${full}px)`]);
    const [short, ...others] = queries('short');
    expect(others).toEqual([]);
    expect(short).toMatch(
      new RegExp(`^\\(${from}px <= width < ${full}px\\) and \\(height < \\d+px\\)$`),
    );
  });

  it('keep broad for a canvas wider than the least full one', () => {
    const [broad, ...others] = queries('broad');
    expect(others).toEqual([]);
    expect(px(/^\(width >= (\d+)px\)$/, broad)).toBeGreaterThan(full);
  });

  it('keep compact for the design of a phone: it ends where the large one starts', () => {
    const compact = queries('compact');
    expect(compact.length).toBeGreaterThan(0);
    for (const query of compact) {
      expect(query).toMatch(new RegExp(`^\\(width < ${from}px\\) and \\(height < \\d+px\\)$`));
    }
  });
});

describe('the canvas of the wrapped', () => {
  const rules = css.slice(css.indexOf('.wrapped-canvas {'), css.indexOf('@custom-variant wide'));
  const [base] = /\.wrapped-canvas \{[^}]+\}/.exec(rules) ?? [''];
  const guarded = rules.slice(rules.indexOf('@supports'));
  // Each design with a least size: the windows it is fitted in, and the size it is drawn at.
  const fitted = [...guarded.matchAll(/@media ([^{]+) \{\s*\.wrapped-canvas \{([^}]+)\}/g)].map(
    ([, media, body]) => ({
      windows: media.split(',').map((condition) => condition.trim()),
      width: px(/--wrapped-least-width: (\d+)px;/, body),
      height: px(/--wrapped-least-height: (\d+)px;/, body),
      most: /--wrapped-most-width: (\d+)px;/.test(body)
        ? px(/--wrapped-most-width: (\d+)px;/, body)
        : null,
    }),
  );
  const [phone, large, whole] = fitted;
  // The widest window that still gets the design of a phone, when it is taller than wide.
  const phoneBelow = px(/\(orientation: portrait\) and \(width < (\d+)px\) and \(height </, rules);

  it('is the container the variants measure, as large as the window unless it is fitted', () => {
    expect(base).toMatch(/container: wrapped \/ size;/);
    expect(base).toMatch(/width: var\(--wrapped-width, 100%\);/);
    expect(base).toMatch(/height: var\(--wrapped-height, 100%\);/);
    expect(base).toMatch(/margin-left: var\(--wrapped-offset, 0\);/);
    expect(base).toMatch(/transform: var\(--wrapped-transform, none\);/);
    // Nothing of the fitting is said outside the check for what it needs.
    expect(base).not.toMatch(/--wrapped-(least|most|scale)/);
  });

  it('is only fitted where the browser can work out the scale and measure the canvas', () => {
    expect(guarded).toMatch(
      /^@supports \(width: calc\(1px \* tan\(atan2\(1px, 1px\)\)\)\) and \(container-type: size\) \{/,
    );
    expect(fitted).toHaveLength(3);
  });

  it('draws the design of a phone only in a window taller than wide, and never out of its sizes', () => {
    expect(phone.windows).toEqual([
      `(orientation: portrait) and (width < ${phone.width}px)`,
      `(orientation: portrait) and (${phone.most}px < width < ${phoneBelow}px)`,
      `(orientation: portrait) and (width < ${phoneBelow}px) and (height < ${phone.height}px)`,
    ]);
    // The usual phones are left as they are: the least size is under theirs.
    expect(phone.width).toBeLessThanOrEqual(390);
    expect(phone.height).toBeLessThanOrEqual(844);
    expect(phone.most).toBeGreaterThanOrEqual(414);
    // And it is never drawn as wide as the large design.
    expect(phone.most).toBeLessThan(phoneBelow);
    expect(phoneBelow).toBeLessThan(from);
  });

  it('draws the large design in every other window, fitted when it is under its least size', () => {
    expect(large.windows).toEqual([
      `(orientation: landscape) and (width < ${large.width}px)`,
      `(${phoneBelow}px <= width < ${large.width}px)`,
      `(orientation: landscape) and (width < ${full}px) and (height < ${large.height}px)`,
    ]);
    // Drawn as snug and short: from the start of the large design to just under the full one.
    expect(large.width).toBeGreaterThanOrEqual(from);
    expect(large.most).toBe(full - 1);
    expect(large.height).toBeLessThan(px(/height < (\d+)px/, queries('short')[0]));
  });

  it('fits the full design in a window too low for it, however wide', () => {
    expect(whole.windows).toEqual([`(width >= ${full}px) and (height < ${whole.height}px)`]);
    expect(whole.width).toBe(full);
    expect(whole.most).toBeNull();
    // The usual desktops are left as they are.
    expect(whole.height).toBeLessThanOrEqual(768);
  });

  it('scales the canvas down as a whole, never up, and centers it', () => {
    const shared = guarded.slice(guarded.lastIndexOf('.wrapped-canvas {'));
    const flat = shared.replace(/\s+/g, ' ');
    expect(flat).toContain(
      '--wrapped-scale: min( 1, tan(atan2(100vw, var(--wrapped-least-width))), tan(atan2(100dvh, var(--wrapped-least-height))) );',
    );
    expect(flat).toContain(
      '--wrapped-width: clamp( var(--wrapped-least-width), calc(100vw / var(--wrapped-scale)), var(--wrapped-most-width, calc(infinity * 1px)) );',
    );
    expect(flat).toContain(
      '--wrapped-height: max(var(--wrapped-least-height), calc(100dvh / var(--wrapped-scale)));',
    );
    expect(flat).toContain(
      '--wrapped-offset: calc((100vw - var(--wrapped-width) * var(--wrapped-scale)) / 2);',
    );
    expect(flat).toContain('--wrapped-transform: scale(var(--wrapped-scale));');
  });
});

describe('the components of the wrapped', () => {
  it('use the designs through the variants, never through a breakpoint of their own', () => {
    for (const code of components) {
      expect(code).not.toMatch(/(?<![\w-])(sm|md|lg|xl|2xl|min-\[\w+\]|max-\[\w+\]):\S/);
      expect(code).toMatch(/(?<![\w-])wide:/);
    }
  });

  it('never set a property with wide and full on the same element', () => {
    const property = (utility: string) => utility.replace(/-?\[?[\w.%#/]+\]?$/, '');
    let checked = 0;
    for (const code of components) {
      for (const [, classes] of code.matchAll(
        /["'`]([^"'`\n]*(?<![\w-])full:[\w[][^"'`\n]*)["'`]/g,
      )) {
        const of = (variant: string) =>
          classes
            .split(/\s+/)
            .filter((name) => name.startsWith(`${variant}:`))
            .map((name) => property(name.slice(variant.length + 1)));
        const wide = of('wide');
        const snug = of('snug');
        for (const name of of('full')) {
          checked++;
          expect(wide).not.toContain(name);
          // What full says from there on, snug says below it.
          expect(snug).toContain(name);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
