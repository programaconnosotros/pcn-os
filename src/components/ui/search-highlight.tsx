'use client';

import { createContext, Fragment, useContext, type CSSProperties, type ReactNode } from 'react';
import { matchRanges } from '@/lib/search-highlight';

const SearchQueryContext = createContext('');

/** Lets every `<Highlight>` below light up what the page's search bar is looking for. */
export function SearchHighlight({ query, children }: { query: string; children: ReactNode }) {
  return <SearchQueryContext.Provider value={query}>{children}</SearchQueryContext.Provider>;
}

/**
 * Wraps every accent-insensitive match of the search (each word on its own) in a `.search-hit`
 * mark: a neon selection that sweeps in with a glitch and keeps a faint shine. The query comes from
 * the nearest `<SearchHighlight>` unless passed.
 */
export function Highlight({ text, query }: { text: string | null | undefined; query?: string }) {
  const contextQuery = useContext(SearchQueryContext);
  const value = text ?? '';
  const ranges = matchRanges(value, query ?? contextQuery);
  if (!ranges.length) return <>{value}</>;

  const parts: ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], i) => {
    if (start > cursor) parts.push(<Fragment key={`t${i}`}>{value.slice(cursor, start)}</Fragment>);
    const hit = value.slice(start, end);
    parts.push(
      // Keyed by the matched text so the sweep replays as the search changes.
      <mark
        key={`m${i}-${hit}`}
        className="search-hit"
        style={{ '--hit-i': Math.min(i, 8) } as CSSProperties}
      >
        {hit}
      </mark>,
    );
    cursor = end;
  });
  if (cursor < value.length) parts.push(<Fragment key="tail">{value.slice(cursor)}</Fragment>);
  return <>{parts}</>;
}
