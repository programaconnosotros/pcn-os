'use client';

import { useEffect, useRef, useState } from 'react';
import { Highlight } from '@/components/ui/search-highlight';
import { cn } from '@/lib/utils';

const CLAMPS = {
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
} as const;

/**
 * A text cut to a few lines with a `[ver más]` button that unfolds it in place. The button only
 * shows up when the text doesn't fit. It sits above stretched links (`relative z-10`), so
 * expanding never triggers the card it lives in.
 */
export function ExpandableText({
  text,
  lines = 3,
  className,
}: {
  text: string;
  lines?: keyof typeof CLAMPS;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const check = () => setOverflowing(element.scrollHeight > element.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);

  return (
    <div className={cn('flex flex-col items-start gap-0.5', className)}>
      <p ref={ref} className={cn('whitespace-pre-line', !expanded && CLAMPS[lines])}>
        <Highlight text={text} />
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((value) => !value);
          }}
          className="relative z-10 font-mono text-[11px] text-pcnGreen-600 transition-colors hover:text-pcnGreen"
        >
          {expanded ? '[ver menos]' : '[ver más]'}
        </button>
      )}
    </div>
  );
}
