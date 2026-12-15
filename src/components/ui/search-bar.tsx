'use client';

import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

interface SearchBarProps {
  searchQuery: string;
  setSearchQuery: (_query: string) => void;
  placeholder?: string;
  /** Accessible name for the input, since the visible prompt is decorative. */
  label?: string;
  className?: string;
}

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

// A shell prompt (`$ grep`) instead of a boxed input. `/` focuses it from anywhere on the page
// and Escape clears it. Typing shows right away in the input, but the page only gets the query
// once the visitor pauses (SEARCH_DEBOUNCE_MS): filtering long lists on every keystroke makes
// typing stutter. Clearing goes through at once.
export function SearchBar({
  searchQuery,
  setSearchQuery,
  placeholder = 'buscar',
  label = 'Buscar',
  className,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(searchQuery);
  const debounced = useDebouncedValue(value);

  // The page changed the query itself (a reset button, a `?q=` prefill): show that.
  const [prevQuery, setPrevQuery] = useState(searchQuery);
  if (prevQuery !== searchQuery) {
    setPrevQuery(searchQuery);
    if (searchQuery !== debounced) setValue(searchQuery);
  }

  useEffect(() => {
    if (debounced !== searchQuery) setSearchQuery(debounced);
    // Only when the typed query settles, not when the page changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // Global search links here with `?q=`, so prefill the filter from the URL once on mount.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search).get('q');
    if (query) setSearchQuery(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <label
      className={cn(
        'flex h-8 w-full max-w-md cursor-text items-center gap-2 rounded-sm border border-pcnGreen-200 bg-black/40 px-2.5 font-mono text-xs transition-all focus-within:border-pcnGreen-600 focus-within:shadow-[0_0_18px_-6px_rgba(4,244,190,0.6)]',
        className,
      )}
    >
      <span aria-hidden className="shrink-0 text-pcnGreen-600 select-none">
        $ grep -i
      </span>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setValue('')}
        placeholder={placeholder}
        aria-label={label}
        spellCheck={false}
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-pcnGreen caret-pcnGreen outline-hidden placeholder:text-muted-foreground/60"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            setValue('');
            inputRef.current?.focus();
          }}
          className="shrink-0 text-muted-foreground transition-colors hover:text-pcnGreen"
        >
          <X className="size-3.5" />
          <span className="sr-only">Limpiar búsqueda</span>
        </button>
      ) : (
        <kbd className="shrink-0 rounded-sm border border-pcnGreen-200 px-1.5 text-[10px] leading-4 text-muted-foreground max-sm:hidden">
          /
        </kbd>
      )}
    </label>
  );
}
