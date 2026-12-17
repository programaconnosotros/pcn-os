import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { OsProcesses, useBackgroundActive } from './os-processes';
import { setWidgetVisible, showAllWidgets, WIDGETS_STORAGE_KEY } from './use-desktop-widgets';

const originalMatchMedia = window.matchMedia;

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

// Open and close animations finish at once, so closed widgets leave the DOM right away.
MotionGlobalConfig.skipAnimations = true;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  localStorage.clear();
  jest.useRealTimers();
  window.matchMedia = originalMatchMedia;
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

describe('useBackgroundActive', () => {
  it('runs while visible and pauses when covered or hidden', () => {
    const { result, rerender } = renderHook(({ covered }) => useBackgroundActive(covered), {
      initialProps: { covered: false },
    });
    expect(result.current).toBe(true);

    rerender({ covered: true });
    expect(result.current).toBe(false);

    rerender({ covered: false });
    setVisibility('hidden');
    expect(result.current).toBe(false);
    setVisibility('visible');
    expect(result.current).toBe(true);
  });

  it('pauses after a few idle minutes and resumes on activity', () => {
    const { result } = renderHook(() => useBackgroundActive(false));
    act(() => jest.advanceTimersByTime(3.5 * 60 * 1000));
    expect(result.current).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('pointermove'));
    });
    expect(result.current).toBe(true);
  });

  it('never runs with reduced motion', () => {
    window.matchMedia = ((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })) as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useBackgroundActive(false));
    expect(result.current).toBe(false);
  });
});

describe('OsProcesses', () => {
  it('renders the four panes and keeps them ticking', () => {
    const { container } = render(<OsProcesses covered={false} />);
    expect(screen.getByText('htop — pcn-prod-01')).toBeInTheDocument();
    expect(screen.getByText('agent@pcn — ~/pcn-os')).toBeInTheDocument();
    expect(screen.getByText('pcn-events --tail -f')).toBeInTheDocument();
    expect(screen.getByText('netmon — edge')).toBeInTheDocument();
    expect(screen.getByText('task 1/3')).toBeInTheDocument();
    expect(screen.getByText(/^1\/12 steps$/)).toBeInTheDocument();

    const eventLines = () => container.querySelectorAll('ol')[1].children.length;
    expect(eventLines()).toBe(8);

    // The first task finishes (12 lines), lingers a few ticks, then the agent starts the next one.
    for (let i = 0; i < 16; i += 1) act(() => jest.advanceTimersByTime(800));
    expect(screen.getByText('task 2/3')).toBeInTheDocument();
    expect(eventLines()).toBe(9);

    // Run every task through to wrap back around to the first.
    for (let i = 0; i < 40; i += 1) act(() => jest.advanceTimersByTime(800));
    expect(screen.getByText(/task \d\/3/)).toBeInTheDocument();
  });

  it('shows the idle status once a task is done', () => {
    render(<OsProcesses covered={false} />);
    for (let i = 0; i < 12; i += 1) act(() => jest.advanceTimersByTime(800));
    expect(screen.getByText('● idle')).toBeInTheDocument();
    expect(screen.getByText('12/12 steps')).toBeInTheDocument();
  });

  it('freezes while covered', () => {
    render(<OsProcesses covered />);
    act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByText('task 1/3')).toBeInTheDocument();
    expect(screen.getByText(/^1\/12 steps$/)).toBeInTheDocument();
  });
});

describe('closing the widgets', () => {
  it('closes a pane from its title bar, remembers it and brings it back', async () => {
    render(<OsProcesses covered={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar htop' }));
    // The exit animation settles on the next microtask.
    await act(async () => {});
    expect(screen.queryByText('htop — pcn-prod-01')).not.toBeInTheDocument();
    expect(screen.getByText('agent@pcn — ~/pcn-os')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(WIDGETS_STORAGE_KEY)!)).toEqual(['htop']);

    act(() => setWidgetVisible('htop', true));
    expect(screen.getByText('htop — pcn-prod-01')).toBeInTheDocument();
    expect(localStorage.getItem(WIDGETS_STORAGE_KEY)).toBeNull();
  });

  it('starts with the panes closed last time and ignores a broken saved value', () => {
    localStorage.setItem(WIDGETS_STORAGE_KEY, JSON.stringify(['agent', 'netmon', 'nope']));
    const { unmount } = render(<OsProcesses covered={false} />);
    expect(screen.queryByText('agent@pcn — ~/pcn-os')).not.toBeInTheDocument();
    expect(screen.queryByText('netmon — edge')).not.toBeInTheDocument();
    expect(screen.getByText('htop — pcn-prod-01')).toBeInTheDocument();
    unmount();

    localStorage.setItem(WIDGETS_STORAGE_KEY, '{not json');
    render(<OsProcesses covered={false} />);
    expect(screen.getAllByRole('button', { name: /^Cerrar / })).toHaveLength(4);
  });

  it('keeps only the close buttons reachable', () => {
    const { container } = render(<OsProcesses covered={false} />);
    expect(container.firstChild).toHaveClass('pointer-events-none');
    expect(screen.getByRole('button', { name: 'Cerrar agente' })).toHaveClass(
      'pointer-events-auto',
    );
    act(() => showAllWidgets());
  });
});

describe('widgets without storage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    showAllWidgets();
  });

  it('still closes and restores widgets when localStorage throws', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    render(<OsProcesses covered={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar htop' }));
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Cerrar htop' })).toBeNull();
    act(() => setWidgetVisible('htop', true));
    expect(screen.getByRole('button', { name: 'Cerrar htop' })).toBeTruthy();
  });
});

describe('covered widgets layer', () => {
  it('is inert while covered and not otherwise', () => {
    const { container, rerender } = render(<OsProcesses covered />);
    expect(container.firstElementChild).toHaveAttribute('inert');
    rerender(<OsProcesses covered={false} />);
    expect(container.firstElementChild).not.toHaveAttribute('inert');
  });
});

describe('focus after closing with the keyboard', () => {
  it('moves to the next widget close button, then to the menu trigger', async () => {
    render(
      <>
        <button data-os-menu-trigger>PCN_OS</button>
        <OsProcesses covered={false} />
      </>,
    );
    const closes = () =>
      screen.getAllByRole('button').filter((b) => b.hasAttribute('data-widget-close'));
    const total = closes().length;
    for (let i = 0; i < total; i++) {
      const first = closes()[0];
      first.focus();
      fireEvent.click(first);
      await act(async () => {});
      if (i < total - 1) {
        expect(document.activeElement).toBe(closes()[0]);
        expect(document.activeElement).not.toBe(first);
      }
    }
    expect(document.activeElement).toBe(screen.getByText('PCN_OS'));
  });
});
