import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchBar } from './search-bar';

const debounce = jest.requireMock('@/hooks/use-debounced-value');
const actualDebounce = jest.requireActual('@/hooks/use-debounced-value');

const Harness = ({ initial = '' }: { initial?: string }) => {
  const [query, setQuery] = useState(initial);
  return (
    <>
      <SearchBar searchQuery={query} setSearchQuery={setQuery} label="Buscar eventos" />
      <output>{query}</output>
      <textarea aria-label="otro campo" />
    </>
  );
};

describe('SearchBar', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('filters as you type', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar eventos' }), 'react');

    expect(screen.getByRole('status')).toHaveTextContent('react');
  });

  it('clears the query with Escape and with the clear button', async () => {
    render(<Harness initial="next" />);
    const input = screen.getByRole('textbox', { name: 'Buscar eventos' });

    await userEvent.type(input, '{Escape}');
    expect(input).toHaveValue('');

    await userEvent.type(input, 'vue');
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });

  it('focuses the input when pressing / anywhere on the page', async () => {
    render(<Harness />);

    await userEvent.keyboard('/');

    expect(screen.getByRole('textbox', { name: 'Buscar eventos' })).toHaveFocus();
  });

  it('does not steal / while typing in another field', async () => {
    render(<Harness />);
    const other = screen.getByRole('textbox', { name: 'otro campo' });

    await userEvent.type(other, 'a/b');

    expect(other).toHaveValue('a/b');
    expect(other).toHaveFocus();
  });

  it('waits for a pause in typing before the page filters, but clears at once', async () => {
    jest.useFakeTimers();
    const useDebounced = jest
      .spyOn(debounce, 'useDebouncedValue')
      .mockImplementation(actualDebounce.useDebouncedValue as never);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<Harness />);
    const input = screen.getByRole('textbox', { name: 'Buscar eventos' });

    await user.type(input, 'react');
    expect(input).toHaveValue('react');
    expect(screen.getByRole('status')).toHaveTextContent('');

    act(() => jest.advanceTimersByTime(actualDebounce.SEARCH_DEBOUNCE_MS));
    expect(screen.getByRole('status')).toHaveTextContent('react');

    await user.type(input, '{Escape}');
    expect(screen.getByRole('status')).toHaveTextContent('');

    useDebounced.mockRestore();
    jest.useRealTimers();
  });

  it('shows a query the page sets itself', async () => {
    const Resettable = () => {
      const [query, setQuery] = useState('');
      return (
        <>
          <SearchBar searchQuery={query} setSearchQuery={setQuery} label="Buscar eventos" />
          <button type="button" onClick={() => setQuery('')}>
            reset
          </button>
        </>
      );
    };
    render(<Resettable />);
    const input = screen.getByRole('textbox', { name: 'Buscar eventos' });

    await userEvent.type(input, 'vue');
    await userEvent.click(screen.getByRole('button', { name: 'reset' }));
    expect(input).toHaveValue('');
  });

  it('prefills the query from ?q= in the URL', () => {
    window.history.replaceState(null, '', '/eventos?q=meetup');

    render(<Harness />);

    expect(screen.getByRole('textbox', { name: 'Buscar eventos' })).toHaveValue('meetup');
  });
});
