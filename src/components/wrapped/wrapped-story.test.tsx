import { act, fireEvent, render, screen } from '@testing-library/react';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { SCREEN_MS, WrappedStory } from './wrapped-story';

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

const frameOf = () => screen.getByRole('progressbar').parentElement!.parentElement!;

/** How full each segment is, from 0 to 1. */
const fills = () =>
  [...screen.getByRole('progressbar').querySelectorAll<HTMLElement>('[data-fill]')].map((fill) =>
    Number(/scaleX\(([\d.]+)\)/.exec(fill.style.transform)?.[1]),
  );

/** Lets `ms` of the clock go by, in short steps so each change of screen gets rendered. */
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 250)
    act(() => jest.advanceTimersByTime(Math.min(250, left)));
};

describe('WrappedStory', () => {
  it('has one segment per screen and fills them up to the current one', () => {
    render(<WrappedStory screens={screens} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.children).toHaveLength(3);
    expect(active()).toBe(1);
    expect(fills()).toEqual([0, 0, 0]);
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

  describe('by itself', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('fills the segment of the current screen and then moves on', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS / 2);
      expect(active()).toBe(1);
      expect(fills()[0]).toBeGreaterThan(0.4);
      expect(fills()[0]).toBeLessThan(0.6);
      expect(fills().slice(1)).toEqual([0, 0]);

      wait(SCREEN_MS / 2 + 100);
      expect(active()).toBe(2);
      expect(screen.getByText('// repo')).toBeInTheDocument();
      // The ones before stay full, the ones after empty.
      expect(fills()[0]).toBe(1);
      expect(fills()[2]).toBe(0);
    });

    it('fills the last screen and stays there', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS * 3 + 1500);
      expect(active()).toBe(3);
      expect(fills()).toEqual([1, 1, 1]);
      wait(SCREEN_MS * 2);
      expect(active()).toBe(3);
      expect(fills()).toEqual([1, 1, 1]);
      expect(screen.getByRole('button', { name: 'verDeNuevo();' })).toBeInTheDocument();
    });

    it('starts the time of the new screen from zero when navigating by hand', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS * 0.9);
      clickAt(0.9);
      expect(active()).toBe(2);
      wait(SCREEN_MS * 0.5);
      expect(active()).toBe(2);
      expect(fills()[1]).toBeLessThan(0.6);

      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      expect(active()).toBe(1);
      wait(SCREEN_MS * 0.5);
      expect(active()).toBe(1);
      expect(fills()[0]).toBeLessThan(0.6);
      expect(fills()[1]).toBe(0);
    });

    it('pauses while the pointer is held down and goes on when it is let go', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS / 4);
      const before = fills()[0];
      fireEvent.pointerDown(frameOf());
      wait(SCREEN_MS * 2);
      expect(active()).toBe(1);
      expect(fills()[0]).toBeCloseTo(before, 1);

      fireEvent.pointerUp(frameOf());
      wait(SCREEN_MS);
      expect(active()).toBe(2);
    });

    it('does not turn the page when a hold is let go, but does on a tap', () => {
      render(<WrappedStory screens={screens} />);
      const frame = frameOf();
      frame.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
      const press = (ms: number) => {
        const down = new Event('pointerdown', { bubbles: true });
        Object.defineProperty(down, 'timeStamp', { value: 1000 });
        const up = new Event('pointerup', { bubbles: true });
        Object.defineProperty(up, 'timeStamp', { value: 1000 + ms });
        fireEvent(frame, down);
        fireEvent(frame, up);
        fireEvent.click(frame, { clientX: 900 });
      };
      press(900);
      expect(active()).toBe(1);
      press(80);
      expect(active()).toBe(2);
    });

    it('pauses and resumes with the space bar', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS / 4);
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
      act(() => void window.dispatchEvent(space));
      expect(space.defaultPrevented).toBe(true);
      wait(SCREEN_MS * 2);
      expect(active()).toBe(1);

      fireEvent.keyDown(window, { key: ' ' });
      wait(SCREEN_MS);
      expect(active()).toBe(2);
    });

    it('leaves the space bar to the button it is pressed on', () => {
      render(<WrappedStory screens={screens} />);
      clickAt(0.9);
      clickAt(0.9);
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true, bubbles: true });
      screen.getByRole('button', { name: 'verDeNuevo();' }).dispatchEvent(space);
      expect(space.defaultPrevented).toBe(false);
    });

    it('pauses while the tab is hidden', () => {
      render(<WrappedStory screens={screens} />);
      const visibility = jest.spyOn(document, 'visibilityState', 'get');
      visibility.mockReturnValue('hidden');
      wait(SCREEN_MS * 2);
      expect(active()).toBe(1);
      visibility.mockReturnValue('visible');
      wait(SCREEN_MS + 100);
      expect(active()).toBe(2);
      visibility.mockRestore();
    });

    it('starts over, and by itself again, from the button of the last screen', () => {
      render(<WrappedStory screens={screens} />);
      wait(SCREEN_MS * 3 + 1500);
      fireEvent.click(screen.getByRole('button', { name: 'verDeNuevo();' }), { clientX: 900 });
      expect(active()).toBe(1);
      expect(fills()).toEqual([0, 0, 0]);
      wait(SCREEN_MS + 100);
      expect(active()).toBe(2);
    });
  });
});
