import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { titleSize } from '@/lib/wrapped/format';
import type { ConvocanteScreen, EventosScreen, OpinionesScreen } from '@/lib/wrapped/screens';
import { compactBelow, ConvocanteBody } from './wrapped-screens';

const convocante = (overrides: Partial<ConvocanteScreen> = {}): ConvocanteScreen => {
  const name = overrides.name ?? 'NextGen Software 2031';
  return {
    kind: 'convocante',
    command: 'eventos',
    title: '// eventos',
    note: null,
    subtitle: 'el más convocante',
    name,
    nameSize: titleSize(name),
    meta: '5 jun · UTN-FRT',
    stats: [
      { value: 206, label: 'inscriptos' },
      { value: 14, label: 'fotos' },
    ],
    photoUrl: 'https://cdn.test/cover.webp',
    flyerUrl: null,
    ...overrides,
  };
};

const heading = () => screen.getByRole('heading', { level: 2 });

describe('ConvocanteBody', () => {
  it('sets a short name at the size of the design', () => {
    render(<ConvocanteBody screen={convocante()} />);
    expect(heading()).toHaveTextContent('NextGen Software 2031');
    expect(heading()).toHaveClass('text-[34px]', 'wide:text-[56px]');
  });

  it('sets a long name smaller instead of cutting a word', () => {
    const name = 'Encuentro latinoamericano de desarrolladores programaConNosotros 2031';
    render(<ConvocanteBody screen={convocante({ name })} />);
    expect(heading()).toHaveTextContent(name);
    expect(heading()).toHaveClass('text-[24px]', 'wide:text-[34px]');
    expect(heading()).not.toHaveClass('break-words');
    expect(heading().className).not.toMatch(/break-all|truncate|line-clamp/);
  });

  it('shows the cover photo when there is one', () => {
    const { container } = render(<ConvocanteBody screen={convocante()} />);
    const image = container.querySelector('img')!;
    expect(image).toHaveAttribute('src', 'https://cdn.test/cover.webp');
    expect(image).toHaveClass('object-cover');
  });

  it('shows the flyer whole when there is no cover photo', () => {
    const { container } = render(
      <ConvocanteBody screen={convocante({ photoUrl: null, flyerUrl: '/flyer.webp' })} />,
    );
    const image = container.querySelector('img')!;
    expect(image).toHaveAttribute('src', '/flyer.webp');
    expect(image).toHaveClass('object-contain');
  });

  it('centers the text when there is neither a photo nor a flyer', () => {
    const { container } = render(
      <ConvocanteBody screen={convocante({ photoUrl: null, flyerUrl: null })} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(heading().closest('.wide\\:mx-auto')).not.toBeNull();
  });

  it('keeps the text in its column next to a picture', () => {
    render(<ConvocanteBody screen={convocante()} />);
    expect(heading().closest('.wide\\:mx-auto')).toBeNull();
  });
});

describe('compactBelow', () => {
  const eventos = (rows: number, more: string | null = null): EventosScreen => ({
    kind: 'eventos',
    command: 'eventos',
    title: '// eventos',
    note: null,
    hero: { value: rows, label: 'eventos organizados' },
    photos: { value: 0, label: 'fotos' },
    rows: Array.from({ length: rows }, (_, index) => ({
      title: `Evento ${index}`,
      place: 'UTN-FRT',
      date: '5 jun',
      photos: null,
    })),
    more,
  });

  it('gives each screen the height under which it stops fitting', () => {
    expect(compactBelow(convocante())).toBe(710);
    expect(compactBelow({ ...convocante(), kind: 'repo' } as never)).toBeUndefined();
  });

  it('asks for more height for Eventos the longer its list is', () => {
    expect(compactBelow(eventos(0))).toBe(690);
    expect(compactBelow(eventos(9))).toBe(690);
    expect(compactBelow(eventos(10))).toBe(780);
    expect(compactBelow(eventos(11))).toBe(780);
    expect(compactBelow(eventos(12))).toBe(840);
    expect(compactBelow(eventos(12, '+ 3 eventos más'))).toBe(840);
  });

  /** Opiniones with one card per list of strips, each strip with that many squares. */
  const opiniones = (...cards: number[][]): OpinionesScreen => ({
    kind: 'opiniones',
    command: 'opiniones',
    title: '// opiniones',
    note: null,
    hero: { value: 114, label: 'opiniones del grupo' },
    stats: [],
    stance: null,
    cards: cards.map((strips, card) => ({
      heading: `tarjeta ${card}`,
      name: 'Modelos de Claude',
      detail: `${strips[0]} momentos`,
      rows: strips.map((squares, row) => ({
        name: `Tecnología ${row}`,
        ariaLabel: `Tecnología ${row}: ${squares}`,
        colors: Array.from({ length: squares }, () => '#04f4be'),
      })),
    })),
    newThisYear: null,
    legend: [],
  });

  it('asks for more height for Opiniones with a tie or a strip longer than a line', () => {
    expect(compactBelow(opiniones())).toBe(820);
    expect(compactBelow(opiniones([17], [17], [12]))).toBe(820);
    expect(compactBelow(opiniones([20], [20], [20]))).toBe(820);
    // A strip that takes two lines of squares.
    expect(compactBelow(opiniones([21], [12], [12]))).toBe(940);
    // Two technologies tied as the most discussed: a card with two strips.
    expect(compactBelow(opiniones([12, 12], [12], [12]))).toBe(940);
    expect(compactBelow(opiniones([24, 24], [24], [24]))).toBe(940);
  });

  it('only answers heights the compact variant of globals.css lists', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const listed = [...css.matchAll(/\[data-compact='(\d+)'\]/g)].map(([, height]) =>
      Number(height),
    );
    const answers = [
      compactBelow(convocante()),
      ...[0, 10, 12].map((rows) => compactBelow(eventos(rows))),
      compactBelow(opiniones([12])),
      compactBelow(opiniones([24, 24])),
      ...(
        ['portada', 'conversaciones', 'temas', 'links', 'consejos', 'comunidad', 'cierre'] as const
      ).map((kind) => compactBelow({ ...convocante(), kind } as never)),
    ];
    for (const height of answers) expect(listed).toContain(height);
  });
});
