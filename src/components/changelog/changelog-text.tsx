import Link from 'next/link';
import { Fragment } from 'react';
import { Highlight } from '@/components/ui/search-highlight';

/**
 * A changelog description, which is plain text written with a couple of conventions: `code` in
 * backticks (a tool, a key, a command) and site routes like /feed. Code reads as a terminal
 * token and routes link to where the change is.
 */
const TOKEN = /`([^`]+)`|(^|[\s(])(\/[a-z0-9][a-z0-9/_-]*[a-z0-9])(?![a-z0-9/_-])/gi;

export type ChangelogToken =
  | { kind: 'text'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'route'; value: string };

export function tokenize(text: string): ChangelogToken[] {
  const tokens: ChangelogToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [whole, code, before = '', route] = match;
    const start = match.index + (code === undefined ? before.length : 0);
    if (start > cursor) tokens.push({ kind: 'text', value: text.slice(cursor, start) });
    tokens.push(
      code !== undefined ? { kind: 'code', value: code } : { kind: 'route', value: route },
    );
    cursor = match.index + whole.length;
  }
  if (cursor < text.length) tokens.push({ kind: 'text', value: text.slice(cursor) });
  return tokens;
}

export function ChangelogText({ text }: { text: string }) {
  return (
    <>
      {tokenize(text).map((token, i) => {
        if (token.kind === 'code')
          return (
            <code
              key={i}
              className="mx-px rounded-[2px] border border-pcnGreen-200 bg-pcnGreen/[0.06] [box-decoration-break:clone] px-1 py-px font-mono text-[0.85em] text-pcnGreen-800"
            >
              <Highlight text={token.value} />
            </code>
          );
        if (token.kind === 'route')
          return (
            <Link
              key={i}
              href={token.value}
              className="font-mono text-[0.9em] text-pcnGreen-700 underline decoration-pcnGreen-300 decoration-dotted underline-offset-[3px] transition-colors hover:text-pcnGreen hover:decoration-pcnGreen"
            >
              <Highlight text={token.value} />
            </Link>
          );
        return (
          <Fragment key={i}>
            <Highlight text={token.value} />
          </Fragment>
        );
      })}
    </>
  );
}
