import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { canRecordWrappedVideo, downloadWrappedVideo } from './export-video';
import { collectPieces, CURSOR } from './terminal-entrance';
import { SCREEN_MS, WrappedStory } from './wrapped-story';

const push = jest.fn();
/** The address of the page the story is on, as the router tells it. */
const PATHNAME = '/wrapped/2031';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => PATHNAME }));

jest.mock('./export-video', () => ({
  ...jest.requireActual('./export-video'),
  canRecordWrappedVideo: jest.fn(),
  downloadWrappedVideo: jest.fn(),
}));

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
  const frame = screen.getByRole('progressbar').parentElement!.parentElement!.parentElement!;
  frame.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
  fireEvent.click(frame, { clientX: 1000 * fraction });
};

const frameOf = () => screen.getByRole('progressbar').parentElement!.parentElement!.parentElement!;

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

/** More than any of these screens takes to come in (command, note, pieces and the settle). */
const ENTRANCE_MS = 2500;

const commandText = () => document.querySelector('[data-wrapped-command]')?.textContent ?? null;
const cursorText = () => document.querySelector('[data-wrapped-cursor]')?.textContent ?? null;

/** The pieces of the screen, in document order, and whether each is in already. */
const pieces = () =>
  collectPieces(document.querySelector('[data-wrapped-body]')!).map(
    (piece) => piece.style.opacity !== '0',
  );

const reduceMotion = (reduce: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
  })) as never;
};

// jsdom can't follow links: stop the default navigation once the component's own click handlers
// have run. `linkFollowed` keeps whether they had left the last click to the link.
let linkFollowed = false;
const stopNavigation = (event: Event) => {
  linkFollowed = !event.defaultPrevented;
  event.preventDefault();
};

describe('WrappedStory', () => {
  beforeEach(() => {
    window.addEventListener('click', stopNavigation);
    jest.useFakeTimers();
    reduceMotion(false);
    // The browser is at the page of the story, unless a test moves it.
    window.history.replaceState(null, '', PATHNAME);
    // As in a browser that cannot encode: the menu has only the images, unless a test says so.
    jest.mocked(canRecordWrappedVideo).mockResolvedValue(false);
  });
  afterEach(() => {
    window.removeEventListener('click', stopNavigation);
    jest.useRealTimers();
  });

  it('has one segment per screen and fills them up to the current one', () => {
    render(<WrappedStory screens={screens} />);
    const bar = screen.getByRole('progressbar', { name: 'Progreso del resumen anual' });
    expect(bar.children).toHaveLength(3);
    expect(active()).toBe(1);
    expect(fills()).toEqual([0, 0, 0]);
  });

  it('tells the frame under which height each screen tightens up', () => {
    render(<WrappedStory screens={screens} />);
    const frame = () => screen.getByRole('progressbar').parentElement!;
    // The portada stops fitting under 690 px; the repo always fits; the last one under 780.
    expect(frame()).toHaveAttribute('data-compact', '690');
    clickAt(0.9);
    expect(frame()).not.toHaveAttribute('data-compact');
    clickAt(0.9);
    expect(frame()).toHaveAttribute('data-compact', '780');
  });

  it('gives the large design smaller margins below the full one, and less air in a low window', () => {
    render(<WrappedStory screens={screens} />);
    const frame = screen.getByRole('progressbar').parentElement!;
    expect(frame).toHaveClass('px-6', 'snug:px-10', 'full:px-[88px]');
    expect(frame).toHaveClass('wide:pt-9', 'wide:pb-12', 'short:pt-4', 'short:pb-5');
    // The margins of the large design are said once per range, never with `wide:` too.
    expect(frame.className).not.toMatch(/wide:px-/);
  });

  it('draws the frame on the canvas and the lines of the entrance out of it', () => {
    const { container } = render(<WrappedStory screens={screens} />);
    const canvas = container.querySelector('.wrapped-canvas')!;
    expect(canvas).toContainElement(screen.getByRole('progressbar'));
    expect(canvas.parentElement).toBe(container.firstElementChild);
    const overlay = container.firstElementChild!.lastElementChild!;
    expect(overlay).toHaveAttribute('aria-hidden');
    expect(canvas).not.toContainElement(overlay as HTMLElement);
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
    act(() => void window.dispatchEvent(right));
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

  describe('Escape', () => {
    beforeEach(() => push.mockClear());
    afterEach(() => document.documentElement.removeAttribute('data-embedded'));

    it('goes home from the full screen page and keeps the page from handling the key', () => {
      render(<WrappedStory screens={screens} />);
      const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      act(() => void window.dispatchEvent(escape));
      expect(push).toHaveBeenCalledTimes(1);
      expect(push).toHaveBeenCalledWith('/');
      expect(escape.defaultPrevented).toBe(true);
    });

    it('only closes the export menu when it is open, and goes home the next time', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.click(screen.getByRole('button', { name: 'Descargar' }));
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(push).toHaveBeenCalledWith('/');
    });

    it('does nothing inside a window of PCN OS, and leaves the key alone', () => {
      document.documentElement.setAttribute('data-embedded', '');
      render(<WrappedStory screens={screens} />);
      const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      act(() => void window.dispatchEvent(escape));
      expect(push).not.toHaveBeenCalled();
      expect(escape.defaultPrevented).toBe(false);
      expect(active()).toBe(1);
    });

    it.each(['dialog', 'listbox'])('does nothing while a %s is open over the page', (role) => {
      render(<WrappedStory screens={screens} />);
      const layer = document.createElement('div');
      layer.setAttribute('role', role);
      document.body.appendChild(layer);
      try {
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(push).not.toHaveBeenCalled();
      } finally {
        // Out of React's tree: taken away here, or it would keep Escape for the tests after.
        layer.remove();
      }
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(push).toHaveBeenCalledWith('/');
    });

    it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])(
      'does nothing with %s held',
      (modifier) => {
        render(<WrappedStory screens={screens} />);
        fireEvent.keyDown(window, { key: 'Escape', [modifier]: true });
        expect(push).not.toHaveBeenCalled();
      },
    );

    it('does nothing when something else took the key first, like a dialog that is gone by the time the story hears it', () => {
      render(<WrappedStory screens={screens} />);
      // As a dialog does: it hears the key on the way down, takes it and closes at once.
      const take = (event: KeyboardEvent) => event.preventDefault();
      document.addEventListener('keydown', take, true);
      try {
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(push).not.toHaveBeenCalled();
      } finally {
        document.removeEventListener('keydown', take, true);
      }
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(push).toHaveBeenCalledWith('/');
    });

    it('asks for home once, however many times Escape is pressed while home loads', () => {
      render(<WrappedStory screens={screens} />);
      for (let press = 0; press < 5; press++) fireEvent.keyDown(window, { key: 'Escape' });
      expect(push).toHaveBeenCalledTimes(1);
    });

    it('ignores the repeats of an Escape held down: the one that closed the export menu does not go on to leave, and nothing is asked for', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.click(screen.getByRole('button', { name: 'Descargar' }));
      fireEvent.keyDown(window, { key: 'Escape' });
      for (let count = 0; count < 5; count++) {
        const repeat = new KeyboardEvent('keydown', {
          key: 'Escape',
          repeat: true,
          cancelable: true,
        });
        act(() => void window.dispatchEvent(repeat));
        expect(repeat.defaultPrevented).toBe(false);
      }
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
      // The next press of its own leaves.
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(push).toHaveBeenCalledTimes(1);
    });

    it('leaves the screen where it is', () => {
      render(<WrappedStory screens={screens} />);
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(active()).toBe(2);
    });
  });

  it('shows the command, the date note and a way home on every screen with a command', () => {
    render(<WrappedStory screens={screens} />);
    // The portada has no command, but has the way home like the rest.
    expect(commandText()).toBeNull();
    expect(screen.getByRole('link', { name: 'cerrar();' })).toHaveAttribute('href', '/');

    clickAt(0.9);
    wait(ENTRANCE_MS);
    expect(commandText()).toBe('wrapped --repo');
    expect(screen.getByText('> datos hasta el 2 de octubre')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cerrar();' })).toHaveAttribute('href', '/');

    clickAt(0.9);
    wait(ENTRANCE_MS);
    expect(commandText()).toBe('wrapped --resumen');
    expect(screen.queryByText('> datos hasta el 2 de octubre')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cerrar();' })).toHaveAttribute('href', '/');
  });

  it('does not turn the page when the link home is clicked', () => {
    render(<WrappedStory screens={screens} />);
    const frame = frameOf();
    frame.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    fireEvent.click(screen.getByRole('link', { name: 'cerrar();' }), { clientX: 900 });
    expect(active()).toBe(1);
  });

  describe('cerrar();', () => {
    const home = () => screen.getByRole('link', { name: 'cerrar();' });
    /** Clicks `cerrar();` and tells whether the link was followed, which here is the way to `/`. */
    const clickHome = (init?: MouseEventInit) => {
      fireEvent.click(home(), init);
      return linkFollowed;
    };

    /** A way back the test can make fail: both promises of a `navigation.traverseTo()`. */
    type WayBack = {
      committed: Promise<void>;
      finished: Promise<void>;
      fail: () => void;
    };
    let waysBack: WayBack[] = [];
    /**
     * `navigation.traverseTo()`: each call is a way back that stays pending until a test fails it.
     */
    const traverseTo = jest.fn();
    /** The key the Navigation API gives the entry at `index` of the pages a test went through. */
    const keyOf = (index: number) => `key-${index}`;
    /** The address of a page of the site, as the Navigation API gives it. */
    const page = (path: string) => `${window.location.origin}${path}`;
    /**
     * The Navigation API of a tab or window that went through these pages of the site, by their
     * addresses, the last one being the entry the browser is at: a single one is a page with no
     * page of the site before it.
     */
    const sitePages = (...urls: (string | null)[]) => {
      const entries = urls.map((url, index) => ({ index, url, key: keyOf(index) }));
      Object.defineProperty(window, 'navigation', {
        configurable: true,
        value: { currentEntry: entries.at(-1), entries: () => entries, traverseTo },
      });
    };
    /** How many entries the history of the tab has, pages of other sites included. */
    let historyLength: jest.SpyInstance | undefined;
    const historyOf = (length: number) => {
      historyLength = jest.spyOn(window.history, 'length', 'get').mockReturnValue(length);
    };
    /**
     * Leaves the address of the browser at `path`: another page once a way out was taken, or this
     * same page with a #fragment or a ?query.
     */
    const browserAt = (path: string) => window.history.replaceState(null, '', path);
    /** Lets the promises that are settled already be heard. */
    const settle = () => act(async () => {});
    const embed = () => document.documentElement.setAttribute('data-embedded', '');

    beforeEach(() => {
      push.mockClear();
      waysBack = [];
      traverseTo.mockReset().mockImplementation(() => {
        // Two promises of their own, as in a browser: hearing one is not hearing the other.
        const rejects: ((_error: Error) => void)[] = [];
        const promise = () => new Promise<void>((_resolve, reject) => void rejects.push(reject));
        const way: WayBack = {
          committed: promise(),
          finished: promise(),
          fail: () => rejects.forEach((reject) => reject(new Error('the way back failed'))),
        };
        waysBack.push(way);
        return { committed: way.committed, finished: way.finished };
      });
    });
    afterEach(() => {
      historyLength?.mockRestore();
      window.history.replaceState(null, '', PATHNAME);
      Reflect.deleteProperty(window, 'navigation');
      document.documentElement.removeAttribute('data-embedded');
    });

    describe('on the full screen page', () => {
      it('calls navigation.traverseTo() once with a plain click when the tab has a page of the site before the wrapped, and neither follows the link to / nor calls router.push', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(traverseTo).toHaveBeenCalledTimes(1);
        expect(traverseTo).toHaveBeenCalledWith(keyOf(0));
        expect(push).not.toHaveBeenCalled();
      });

      it('calls navigation.traverseTo() once from the cerrar(); next to the export menu too, without following the link to / or calling router.push', async () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} exportYear={2026} />);
        await settle();
        expect(clickHome()).toBe(false);
        expect(traverseTo).toHaveBeenCalledTimes(1);
        expect(push).not.toHaveBeenCalled();
      });

      it('neither follows the link to / nor calls navigation.traverseTo() or router.push on a click with the address of the browser already at another page and a page of the site before it', () => {
        // The way back was taken: the browser is at the changelog, the wrapped still on screen.
        sitePages(page('/feed'), page('/changelog'));
        browserAt('/changelog');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      });

      it('neither follows the link to / nor calls navigation.traverseTo() or router.push on a click with the address of the browser already at another page and no page of the site before it', () => {
        sitePages(page('/changelog'));
        browserAt('/changelog');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      });

      it('follows the link to / on a click after Escape asked for home, with a page of the site before the wrapped, without calling navigation.traverseTo() or asking router.push again', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(push).toHaveBeenCalledTimes(1);
        expect(clickHome()).toBe(true);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).toHaveBeenCalledTimes(1);
      });

      it('leaves no rejection unhandled when the way back fails, neither of committed nor of finished', async () => {
        // The clock of the story aside: the rejections nobody heard are told a turn later.
        jest.useRealTimers();
        const unhandled: unknown[] = [];
        const onUnhandled = (_reason: unknown, promise: unknown) => unhandled.push(promise);
        process.on('unhandledRejection', onUnhandled);
        try {
          sitePages(page('/changelog'), page('/wrapped/2031'));
          render(<WrappedStory screens={screens} />);
          expect(clickHome()).toBe(false);
          expect(traverseTo).toHaveBeenCalledTimes(1);
          waysBack[0].fail();
          await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
          expect(unhandled).toEqual([]);
          // Both did reject, and both had someone listening.
          await expect(waysBack[0].committed).rejects.toThrow('the way back failed');
          await expect(waysBack[0].finished).rejects.toThrow('the way back failed');
        } finally {
          process.off('unhandledRejection', onUnhandled);
        }
      });

      it('calls navigation.traverseTo() once, with the key of the last page of another path, on a click with entries of this same page in between, one with a #fragment and one with a ?query, and does not follow the link to /', () => {
        sitePages(
          page('/feed'),
          page('/changelog'),
          page('/wrapped/2031'),
          page('/wrapped/2031#detalle'),
          page('/wrapped/2031?x=1'),
        );
        browserAt('/wrapped/2031?x=1');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(traverseTo).toHaveBeenCalledTimes(1);
        expect(traverseTo).toHaveBeenCalledWith(keyOf(1));
        expect(push).not.toHaveBeenCalled();
      });

      it('follows the link to / when the only entries before are of this same page, and calls neither navigation.traverseTo() nor router.push', () => {
        sitePages(page('/wrapped/2031'), page('/wrapped/2031?x=1'), page('/wrapped/2031#detalle'));
        browserAt('/wrapped/2031#detalle');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(true);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      });

      it('calls navigation.traverseTo() with the key of the entry before when that entry has a null address, and does not follow the link to /', () => {
        sitePages(null, page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(traverseTo).toHaveBeenCalledTimes(1);
        expect(traverseTo).toHaveBeenCalledWith(keyOf(0));
      });

      it('follows the link to / in a browser without window.navigation, even with a history longer than 1, and calls nothing', () => {
        historyOf(3);
        render(<WrappedStory screens={screens} />);
        expect('navigation' in window).toBe(false);
        expect(clickHome()).toBe(true);
        expect(push).not.toHaveBeenCalled();
      });

      it('follows the link to / when the wrapped is the only page of the site in the tab, even with a history longer than 1, and calls neither navigation.traverseTo() nor router.push', () => {
        sitePages(page('/wrapped/2031'));
        historyOf(3);
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(true);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      });

      it('leaves Escape going home with a page of the site before the wrapped, without calling navigation.traverseTo()', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(push).toHaveBeenCalledTimes(1);
        expect(push).toHaveBeenCalledWith('/');
        expect(traverseTo).not.toHaveBeenCalled();
      });
    });

    describe('inside a window of PCN OS', () => {
      beforeEach(embed);

      it('calls router.push with the path, query and hash of the page the window showed before, never navigation.traverseTo(), and does not follow the link to /', () => {
        sitePages(page('/changelog?area=wrapped#2026-12-07'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(push).toHaveBeenCalledTimes(1);
        expect(push).toHaveBeenCalledWith('/changelog?area=wrapped#2026-12-07');
        expect(traverseTo).not.toHaveBeenCalled();
      });

      it.each([
        ['null', null],
        ['empty', ''],
      ])(
        'follows the link to / when the address of the page before is %s, and calls neither router.push nor navigation.traverseTo()',
        (_name, url) => {
          sitePages(url, page('/wrapped/2031'));
          render(<WrappedStory screens={screens} />);
          expect(clickHome()).toBe(true);
          expect(push).not.toHaveBeenCalled();
          expect(traverseTo).not.toHaveBeenCalled();
        },
      );

      it('calls router.push with the page of another path, over an entry of this same page with a #fragment in between, never navigation.traverseTo(), and does not follow the link to /', () => {
        sitePages(
          page('/changelog?area=wrapped'),
          page('/wrapped/2031'),
          page('/wrapped/2031#detalle'),
        );
        browserAt('/wrapped/2031#detalle');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(push.mock.calls).toEqual([['/changelog?area=wrapped']]);
        expect(traverseTo).not.toHaveBeenCalled();
      });

      it('neither follows the link to / nor calls router.push or navigation.traverseTo() on a click with the address of the browser already at another page', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'), page('/changelog'));
        browserAt('/changelog');
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(push).not.toHaveBeenCalled();
        expect(traverseTo).not.toHaveBeenCalled();
      });

      it('follows the link to / when the wrapped is the only page the window showed, and calls neither router.push nor navigation.traverseTo()', () => {
        sitePages(page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(true);
        expect(push).not.toHaveBeenCalled();
        expect(traverseTo).not.toHaveBeenCalled();
      });

      it('follows the link to / in a browser without window.navigation, and calls nothing', () => {
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(true);
        expect(push).not.toHaveBeenCalled();
      });

      it('never calls navigation.traverseTo() on a double click: each click asks router.push for the page before and neither follows the link to /', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        expect(clickHome()).toBe(false);
        expect(clickHome()).toBe(false);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push.mock.calls).toEqual([['/changelog'], ['/changelog']]);
      });
    });

    describe.each([
      ['on the full screen page', () => {}],
      ['inside a window of PCN OS', embed],
    ])('%s', (_where, prepare) => {
      beforeEach(prepare);

      it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])(
        'leaves the link to open as any link with %s held, even with a page of the site before the wrapped: it calls neither navigation.traverseTo() nor router.push',
        (modifier) => {
          sitePages(page('/changelog'), page('/wrapped/2031'));
          render(<WrappedStory screens={screens} />);
          expect(clickHome({ [modifier]: true })).toBe(true);
          expect(traverseTo).not.toHaveBeenCalled();
          expect(push).not.toHaveBeenCalled();
        },
      );

      it('leaves the link alone on a middle click, even with a page of the site before the wrapped: neither its auxclick nor a click of that button calls navigation.traverseTo() or router.push', () => {
        sitePages(page('/changelog'), page('/wrapped/2031'));
        render(<WrappedStory screens={screens} />);
        // What a browser sends for the middle button, and a click that says it came from it.
        const auxClick = new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true });
        expect(fireEvent(home(), auxClick)).toBe(true);
        expect(clickHome({ button: 1 })).toBe(true);
        expect(traverseTo).not.toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
      });
    });
  });

  describe('the export menu', () => {
    const icon = () => screen.getByRole('button', { name: 'Descargar' });
    const menu = () => screen.queryByRole('menu');

    it('is not there without a year to export: the row is the one of always', () => {
      render(<WrappedStory screens={screens} />);
      expect(screen.queryByRole('button', { name: 'Descargar' })).not.toBeInTheDocument();
      expect(document.querySelector('[data-wrapped-export]')).toBeNull();
    });

    it('does not find out whether the browser can make videos for who has no menu', async () => {
      jest.mocked(canRecordWrappedVideo).mockClear();
      const { unmount } = render(<WrappedStory screens={screens} />);
      await act(async () => {});
      expect(canRecordWrappedVideo).not.toHaveBeenCalled();
      unmount();
      render(<WrappedStory screens={screens} exportYear={2026} />);
      await act(async () => {});
      expect(canRecordWrappedVideo).toHaveBeenCalledTimes(1);
    });

    it('sits to the left of the way home', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      const home = screen.getByRole('link', { name: 'cerrar();' });
      expect(icon().compareDocumentPosition(home) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // In the same row, inside the box that centres it on the link.
      expect(icon().closest('[data-wrapped-export]')!.parentElement!.parentElement).toBe(
        home.parentElement,
      );
    });

    it('opens and closes without turning the page', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.click(icon());
      expect(menu()).toBeInTheDocument();
      fireEvent.click(screen.getByText('$ wrapped --export'));
      expect(menu()).toBeInTheDocument();
      fireEvent.click(icon());
      expect(menu()).not.toBeInTheDocument();
      expect(active()).toBe(1);
    });

    it('closes with a tap outside, which does not turn the page, and with Escape', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.click(icon());
      fireEvent.click(frameOf());
      expect(menu()).not.toBeInTheDocument();
      expect(active()).toBe(1);

      fireEvent.click(icon());
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(menu()).not.toBeInTheDocument();
      expect(active()).toBe(1);

      // Closed, a tap turns the page again.
      fireEvent.click(frameOf());
      expect(active()).toBe(2);
    });

    it('pauses the story while it is open', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.click(icon());
      wait(ENTRANCE_MS + SCREEN_MS * 2);
      expect(active()).toBe(1);
      fireEvent.click(icon());
      wait(ENTRANCE_MS + SCREEN_MS + 500);
      expect(active()).toBe(2);
    });

    it('downloads the screen being shown', () => {
      render(<WrappedStory screens={screens} exportYear={2026} />);
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      fireEvent.click(icon());
      expect(screen.getByRole('menuitem', { name: /story/ })).toHaveAttribute(
        'href',
        '/wrapped/2026/export/2/story',
      );
    });

    it('keeps the screen, the menu and the focus when the left or right arrow is pressed with the focus on a duration inside the open menu, and changes the screen again with the focus on the icon, outside the menu', async () => {
      jest.mocked(canRecordWrappedVideo).mockResolvedValue(true);
      render(<WrappedStory screens={screens} exportYear={2026} />);
      await act(async () => {});
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(active()).toBe(2);
      fireEvent.click(icon());
      const ten = () => screen.getByRole('menuitemradio', { name: '10 s' });
      act(() => ten().focus());
      expect(menu()).toContainElement(ten());

      for (const key of ['ArrowRight', 'ArrowLeft']) {
        fireEvent.keyDown(ten(), { key });
        expect(active()).toBe(2);
        expect(menu()).toBeInTheDocument();
        expect(ten()).toHaveFocus();
      }

      // On the icon the focus is out of the menu, which is still open: the arrows are the story's.
      act(() => icon().focus());
      fireEvent.keyDown(icon(), { key: 'ArrowRight' });
      expect(active()).toBe(3);
      fireEvent.keyDown(icon(), { key: 'ArrowLeft' });
      expect(active()).toBe(2);
      expect(menu()).toBeInTheDocument();
    });

    describe('with a video being made', () => {
      type Recording = { path: string; fileName: string; signal: AbortSignal; resolve: () => void };
      let recordings: Recording[] = [];
      const videoRow = (format: string) =>
        within(screen.getByRole('group', { name: '// video' })).getByRole('menuitem', {
          name: new RegExp(`^${format}`),
        });

      beforeEach(() => {
        recordings = [];
        jest.mocked(canRecordWrappedVideo).mockResolvedValue(true);
        jest.mocked(downloadWrappedVideo).mockImplementation(
          (path, fileName, _progress, signal) =>
            new Promise<void>((resolve) => {
              recordings.push({ path, fileName, signal: signal!, resolve });
            }),
        );
      });

      /** The story with the video of its first screen started and the menu closed again. */
      const startVideo = async () => {
        const view = render(<WrappedStory screens={screens} exportYear={2026} />);
        await act(async () => {});
        fireEvent.click(icon());
        await act(async () => fireEvent.click(videoRow('story')));
        expect(recordings).toHaveLength(1);
        fireEvent.click(icon());
        expect(menu()).not.toBeInTheDocument();
        return view;
      };

      it('keeps making it when the story moves on by itself with the menu closed, until it is downloaded', async () => {
        await startVideo();
        wait(ENTRANCE_MS + SCREEN_MS + 500);
        expect(active()).toBe(2);
        wait(ENTRANCE_MS + SCREEN_MS + 500);
        expect(active()).toBe(3);
        expect(recordings[0].signal.aborted).toBe(false);

        // Meanwhile no other can start, on whatever screen the menu is opened.
        fireEvent.click(icon());
        expect(videoRow('post')).toBeDisabled();
        expect(videoRow('story')).toBeDisabled();
        expect(videoRow('story')).toHaveTextContent('story1080×1920');

        // It ends: the file is the one of the screen it was asked on, and the rows are free.
        await act(async () => recordings[0].resolve());
        expect(recordings[0].signal.aborted).toBe(false);
        expect(recordings[0].path).toBe('/wrapped/2026/export/1/story');
        expect(recordings[0].fileName).toBe('wrapped-2026-01-portada-story.mp4');
        expect(videoRow('post')).toBeEnabled();
        expect(videoRow('story')).toBeEnabled();
      });

      it('keeps making it when the screen is changed with the arrows, forward and back', async () => {
        await startVideo();
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(active()).toBe(2);
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(active()).toBe(3);
        fireEvent.keyDown(window, { key: 'ArrowLeft' });
        fireEvent.keyDown(window, { key: 'ArrowLeft' });
        expect(active()).toBe(1);
        expect(recordings[0].signal.aborted).toBe(false);

        // Back on its screen, the menu still says it is being made.
        fireEvent.click(icon());
        expect(videoRow('story')).toHaveAttribute('aria-busy', 'true');
        expect(videoRow('story')).toHaveTextContent('story0%');
        await act(async () => recordings[0].resolve());
        expect(videoRow('story')).toHaveTextContent('story1080×1920');
        expect(recordings).toHaveLength(1);
      });

      it('keeps making it when the story starts over from the last screen', async () => {
        await startVideo();
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        fireEvent.click(screen.getByRole('button', { name: 'verDeNuevo();' }));
        expect(active()).toBe(1);
        expect(recordings[0].signal.aborted).toBe(false);
      });

      it('drops it when the page is left', async () => {
        const { unmount } = await startVideo();
        fireEvent.keyDown(window, { key: 'ArrowRight' });
        expect(recordings[0].signal.aborted).toBe(false);
        unmount();
        expect(recordings[0].signal.aborted).toBe(true);
      });
    });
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

  describe('the entrance', () => {
    it('types the command with a cursor, then shows the date note', () => {
      render(<WrappedStory screens={screens} />);
      clickAt(0.9);
      const note = screen.getByText('> datos hasta el 2 de octubre');
      expect(commandText()).toBe('');
      expect(note.style.opacity).toBe('0');

      const typed: string[] = [];
      for (let elapsed = 0; elapsed < 300; elapsed += 50) {
        wait(50);
        typed.push(commandText()!);
        expect(cursorText()).toBe(CURSOR);
        expect(note.style.opacity).toBe('0');
      }
      // Letter by letter: each reading is the start of the command, and longer than the last.
      for (const text of typed) expect('wrapped --repo'.startsWith(text)).toBe(true);
      expect(new Set(typed).size).toBeGreaterThan(3);
      expect(typed.at(-1)!.length).toBeLessThan('wrapped --repo'.length);

      wait(ENTRANCE_MS);
      expect(commandText()).toBe('wrapped --repo');
      expect(cursorText()).toBe('');
      expect(note.style.opacity).not.toBe('0');
    });

    it('starts the portada straight away: it has no command', () => {
      render(<WrappedStory screens={screens} />);
      expect(commandText()).toBeNull();
      wait(50);
      expect(pieces()[0]).toBe(true);
    });

    it('brings the pieces in one by one, in the order they are read', () => {
      render(<WrappedStory screens={screens} />);
      const seen: boolean[][] = [pieces()];
      expect(seen[0].length).toBeGreaterThan(4);
      // The portada has no command to type first: its first piece is in from the start.
      expect(seen[0]).toEqual([true, ...seen[0].slice(1).map(() => false)]);
      for (let elapsed = 0; elapsed < ENTRANCE_MS; elapsed += 50) {
        wait(50);
        seen.push(pieces());
      }
      for (const shown of seen) {
        // Whatever is in is everything up to some point of the page, never a later piece first.
        const firstHidden = shown.indexOf(false);
        expect(firstHidden === -1 || shown.slice(firstHidden).every((piece) => !piece)).toBe(true);
      }
      const counts = seen.map((shown) => shown.filter(Boolean).length);
      expect(new Set(counts).size).toBe(seen[0].length);
      expect(seen.at(-1)!.every(Boolean)).toBe(true);
    });

    it('plays again when coming back to a screen', () => {
      render(<WrappedStory screens={screens} />);
      wait(ENTRANCE_MS);
      expect(pieces().every(Boolean)).toBe(true);
      clickAt(0.9);
      clickAt(0.1);
      expect(
        pieces()
          .slice(1)
          .every((shown) => !shown),
      ).toBe(true);
      wait(ENTRANCE_MS);
      expect(pieces().every(Boolean)).toBe(true);
    });

    it('holds the time of the screen until the entrance is over', () => {
      render(<WrappedStory screens={screens} />);
      clickAt(0.9);
      wait(200);
      expect(commandText()!.length).toBeLessThan('wrapped --repo'.length);
      expect(fills()[1]).toBe(0);
      wait(ENTRANCE_MS);
      expect(fills()[1]).toBeGreaterThan(0);
      expect(fills()[1]).toBeLessThan(ENTRANCE_MS / SCREEN_MS);
    });

    it('stops with the pause, the command half typed and the pieces as they were', () => {
      render(<WrappedStory screens={screens} />);
      clickAt(0.9);
      wait(200);
      const typed = commandText()!;
      const shown = pieces();
      expect(typed.length).toBeGreaterThan(0);
      expect(typed.length).toBeLessThan('wrapped --repo'.length);

      fireEvent.keyDown(window, { key: ' ' });
      wait(SCREEN_MS);
      expect(commandText()).toBe(typed);
      expect(cursorText()).toBe(CURSOR);
      expect(pieces()).toEqual(shown);
      expect(fills()[1]).toBe(0);
      expect(active()).toBe(2);

      fireEvent.keyDown(window, { key: ' ' });
      wait(ENTRANCE_MS);
      expect(commandText()).toBe('wrapped --repo');
      expect(pieces().every(Boolean)).toBe(true);
    });

    it('stops while the pointer is held down too', () => {
      render(<WrappedStory screens={screens} />);
      wait(150);
      const shown = pieces();
      expect(shown.some(Boolean)).toBe(true);
      expect(shown.every(Boolean)).toBe(false);
      fireEvent.pointerDown(frameOf());
      wait(SCREEN_MS);
      expect(pieces()).toEqual(shown);
      fireEvent.pointerUp(frameOf());
      wait(ENTRANCE_MS);
      expect(pieces().every(Boolean)).toBe(true);
    });

    it('shows everything at once with reduced motion, without typing', () => {
      reduceMotion(true);
      render(<WrappedStory screens={screens} />);
      expect(pieces().every(Boolean)).toBe(true);
      clickAt(0.9);
      expect(commandText()).toBe('wrapped --repo');
      expect(cursorText()).toBe('');
      expect(screen.getByText('> datos hasta el 2 de octubre').style.opacity).not.toBe('0');
      expect(pieces().every(Boolean)).toBe(true);
    });
  });

  describe('by itself', () => {
    it('fills the segment of the current screen and then moves on', () => {
      render(<WrappedStory screens={screens} />);
      wait(ENTRANCE_MS + SCREEN_MS / 2);
      expect(active()).toBe(1);
      expect(fills()[0]).toBeGreaterThan(0.4);
      expect(fills()[0]).toBeLessThan(0.85);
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
      wait((SCREEN_MS + ENTRANCE_MS) * 3);
      expect(active()).toBe(3);
      expect(fills()).toEqual([1, 1, 1]);
      wait(SCREEN_MS * 2);
      expect(active()).toBe(3);
      expect(fills()).toEqual([1, 1, 1]);
      expect(screen.getByRole('button', { name: 'verDeNuevo();' })).toBeInTheDocument();
    });

    it('starts the time of the new screen from zero when navigating by hand', () => {
      render(<WrappedStory screens={screens} />);
      wait(ENTRANCE_MS + SCREEN_MS * 0.6);
      clickAt(0.9);
      expect(active()).toBe(2);
      wait(SCREEN_MS * 0.5);
      expect(active()).toBe(2);
      expect(fills()[1]).toBeLessThan(0.5);

      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      expect(active()).toBe(1);
      wait(SCREEN_MS * 0.5);
      expect(active()).toBe(1);
      expect(fills()[0]).toBeLessThan(0.5);
      expect(fills()[1]).toBe(0);
    });

    it('pauses while the pointer is held down and goes on when it is let go', () => {
      render(<WrappedStory screens={screens} />);
      wait(ENTRANCE_MS + SCREEN_MS / 4);
      const before = fills()[0];
      expect(before).toBeGreaterThan(0);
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
      wait(ENTRANCE_MS + SCREEN_MS / 4);
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
      act(() => void window.dispatchEvent(space));
      expect(space.defaultPrevented).toBe(true);
      wait(SCREEN_MS * 2);
      expect(active()).toBe(1);

      fireEvent.keyDown(window, { key: ' ' });
      wait(SCREEN_MS);
      expect(active()).toBe(2);
    });

    it('ignores the repeats of a space bar held down, and still keeps the page from scrolling', () => {
      render(<WrappedStory screens={screens} />);
      wait(ENTRANCE_MS + SCREEN_MS / 4);
      fireEvent.keyDown(window, { key: ' ' });
      // An odd number of repeats would resume it if each one toggled the pause.
      for (let count = 0; count < 3; count++) {
        const repeat = new KeyboardEvent('keydown', { key: ' ', repeat: true, cancelable: true });
        act(() => void window.dispatchEvent(repeat));
        expect(repeat.defaultPrevented).toBe(true);
      }
      wait(SCREEN_MS * 2);
      expect(active()).toBe(1);

      // The next press of its own resumes it.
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
      expect(
        pieces()
          .slice(1)
          .every((shown) => !shown),
      ).toBe(true);
      visibility.mockReturnValue('visible');
      wait(ENTRANCE_MS + SCREEN_MS);
      expect(active()).toBe(2);
      visibility.mockRestore();
    });

    it('starts over, and by itself again, from the button of the last screen', () => {
      render(<WrappedStory screens={screens} />);
      wait((SCREEN_MS + ENTRANCE_MS) * 3);
      fireEvent.click(screen.getByRole('button', { name: 'verDeNuevo();' }), { clientX: 900 });
      expect(active()).toBe(1);
      expect(fills()).toEqual([0, 0, 0]);
      wait(ENTRANCE_MS + SCREEN_MS);
      expect(active()).toBe(2);
    });
  });
});
