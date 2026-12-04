import { render, screen } from '@testing-library/react';
import { titleSize } from '@/lib/wrapped/format';
import type { ConvocanteScreen, EventosScreen } from '@/lib/wrapped/screens';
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
    expect(heading()).toHaveClass('text-[34px]', 'lg:text-[56px]');
  });

  it('sets a long name smaller instead of cutting a word', () => {
    const name = 'Encuentro latinoamericano de desarrolladores programaConNosotros 2031';
    render(<ConvocanteBody screen={convocante({ name })} />);
    expect(heading()).toHaveTextContent(name);
    expect(heading()).toHaveClass('text-[24px]', 'lg:text-[34px]');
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
    expect(heading().closest('.lg\\:mx-auto')).not.toBeNull();
  });

  it('keeps the text in its column next to a picture', () => {
    render(<ConvocanteBody screen={convocante()} />);
    expect(heading().closest('.lg\\:mx-auto')).toBeNull();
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
});
