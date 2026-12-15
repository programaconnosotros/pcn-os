import { act, renderHook } from '@testing-library/react';

const { useDebouncedValue, SEARCH_DEBOUNCE_MS } =
  jest.requireActual<typeof import('./use-debounced-value')>('./use-debounced-value');

describe('useDebouncedValue', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('passes a value on once it stops changing', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value), {
      initialProps: { value: 'a' },
    });
    expect(result.current).toBe('a');

    rerender({ value: 'ab' });
    act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    rerender({ value: 'abc' });
    act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    expect(result.current).toBe('a');

    act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe('abc');
  });

  it('lets an empty value and a zero delay through at once', () => {
    const { result, rerender } = renderHook(({ value, delay }) => useDebouncedValue(value, delay), {
      initialProps: { value: 'abc', delay: SEARCH_DEBOUNCE_MS },
    });

    rerender({ value: '', delay: SEARCH_DEBOUNCE_MS });
    expect(result.current).toBe('');

    rerender({ value: 'x', delay: 0 });
    expect(result.current).toBe('x');
  });
});
