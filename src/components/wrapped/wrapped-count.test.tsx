import { act, render } from '@testing-library/react';
import { COUNT_MS, WrappedCount } from './wrapped-count';

const shown = (container: HTMLElement) =>
  Number(container.querySelector('[data-wrapped-count]')!.textContent);

describe('WrappedCount', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('counts from zero up to the value, never going back', () => {
    const { container } = render(<WrappedCount value={415} />);
    expect(shown(container)).toBe(0);

    const seen: number[] = [];
    for (let elapsed = 0; elapsed < COUNT_MS; elapsed += 60) {
      act(() => jest.advanceTimersByTime(60));
      seen.push(shown(container));
    }
    expect(seen.some((value) => value > 0 && value < 415)).toBe(true);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);

    act(() => jest.advanceTimersByTime(200));
    expect(shown(container)).toBe(415);
  });

  it('counts with reduced motion too', () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as never;
    const { container } = render(<WrappedCount value={80} />);
    expect(shown(container)).toBe(0);
    act(() => jest.advanceTimersByTime(COUNT_MS / 2));
    expect(shown(container)).toBeGreaterThan(0);
    expect(shown(container)).toBeLessThan(80);
  });

  it('keeps the final number for screen readers from the first frame', () => {
    const { container } = render(<WrappedCount value={415} />);
    expect(container.querySelector('.sr-only')).toHaveTextContent('415');
    expect(container.querySelector('[data-wrapped-count]')).toHaveAttribute('aria-hidden');
  });

  it('leaves the final number when it goes away halfway', () => {
    const { container, unmount } = render(<WrappedCount value={415} />);
    const node = container.querySelector('[data-wrapped-count]')!;
    act(() => jest.advanceTimersByTime(100));
    unmount();
    expect(node.textContent).toBe('415');
  });
});
