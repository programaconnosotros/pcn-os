import { fireEvent, render, screen } from '@testing-library/react';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { WrappedStory } from './wrapped-story';

const base = { note: null, title: null };

/** A portada, a repo and a cierre are enough to walk the frame: each tells which one it is. */
const screens: WrappedScreen[] = [
  {
    ...base,
    kind: 'portada',
    command: null,
    title: '// wrapped 2031',
    headline: 'El 2031 de la comunidad',
    tagline: 'tagline',
    treeCommand: 'tree wrapped/',
    branches: ['eventos', 'resumen'],
  },
  {
    ...base,
    kind: 'repo',
    command: 'repo',
    title: '// repo',
    note: '> datos hasta el 2 de octubre',
    hero: { value: 12, label: 'commits en 2031' },
    stats: [],
    weekly: null,
    rows: [],
    codeLine: null,
  },
  {
    ...base,
    kind: 'cierre',
    command: 'resumen',
    year: 2031,
    name: 'programaConNosotros',
    theme: null,
    grid: [],
    site: 'programaconnosotros.com',
  },
];

const active = () => screen.getByRole('progressbar').querySelectorAll('[data-active]').length;

/** Click at `fraction` of the width (the frame measures itself with getBoundingClientRect). */
const clickAt = (fraction: number) => {
  const frame = screen.getByRole('progressbar').parentElement!.parentElement!;
  frame.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
  fireEvent.click(frame, { clientX: 1000 * fraction });
};

describe('WrappedStory', () => {
  it('has one segment per screen and fills them up to the current one', () => {
    render(<WrappedStory screens={screens} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.children).toHaveLength(3);
    expect(active()).toBe(1);
    expect(bar.children[0]).toHaveClass('bg-pcnGreen');
    expect(bar.children[1]).toHaveClass('bg-[#333333]');
  });

  it('goes forward on the right 70% and back on the left 30%', () => {
    render(<WrappedStory screens={screens} />);
    clickAt(0.85);
    expect(active()).toBe(2);
    expect(screen.getByText('// repo')).toBeInTheDocument();
    clickAt(0.31);
    expect(active()).toBe(3);
    clickAt(0.29);
    expect(active()).toBe(2);
    clickAt(0.1);
    expect(active()).toBe(1);
  });

  it('does nothing going back from the first screen or forward from the last', () => {
    render(<WrappedStory screens={screens} />);
    clickAt(0.1);
    expect(active()).toBe(1);
    clickAt(0.9);
    clickAt(0.9);
    expect(active()).toBe(3);
    clickAt(0.9);
    expect(active()).toBe(3);
  });

  it('moves with the arrow keys', () => {
    render(<WrappedStory screens={screens} />);
    const right = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
    window.dispatchEvent(right);
    expect(right.defaultPrevented).toBe(true);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(active()).toBe(3);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(active()).toBe(2);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(active()).toBe(1);
  });

  it('leaves other keys and modified arrows alone', () => {
    render(<WrappedStory screens={screens} />);
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'ArrowRight', metaKey: true });
    expect(active()).toBe(1);
  });

  it('shows the command, the date note and a way home on every screen with a command', () => {
    render(<WrappedStory screens={screens} />);
    // The portada has no command, but has the way home like the rest.
    expect(screen.queryByText('wrapped --repo', { exact: false })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cd ~' })).toHaveAttribute('href', '/');

    clickAt(0.9);
    expect(screen.getByText('wrapped --repo', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('> datos hasta el 2 de octubre')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cd ~' })).toHaveAttribute('href', '/');

    clickAt(0.9);
    expect(screen.getByText('wrapped --resumen', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('> datos hasta el 2 de octubre')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cd ~' })).toHaveAttribute('href', '/');
  });

  it('does not turn the page when the link home is clicked', () => {
    render(<WrappedStory screens={screens} />);
    const frame = screen.getByRole('progressbar').parentElement!.parentElement!;
    frame.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    fireEvent.click(screen.getByRole('link', { name: 'cd ~' }), { clientX: 900 });
    expect(active()).toBe(1);
  });

  it('starts over from the button of the last screen', () => {
    render(<WrappedStory screens={screens} />);
    clickAt(0.9);
    clickAt(0.9);
    expect(active()).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'verDeNuevo();' }), { clientX: 900 });
    expect(active()).toBe(1);
    expect(screen.getByText('// wrapped 2031')).toBeInTheDocument();
  });
});
