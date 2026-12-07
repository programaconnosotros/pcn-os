import { FeaturedShine } from '@/components/ui/featured-shine';
import { defaultWrappedYear, isFirstWrappedDecember } from '@/lib/wrapped/year';
import { cn } from '@/lib/utils';
import { Rewind } from 'lucide-react';
import Link from 'next/link';

/**
 * A slim invitation to the wrapped, shown only while it is new (see `isFirstWrappedDecember`) and
 * to everyone, signed in or not. It reads today's date while rendering, so it belongs on pages
 * rendered per request, like the home; a prerendered page would freeze the date of the build.
 */
export const WrappedRibbon = ({ className }: { className?: string }) => {
  const now = new Date();
  if (!isFirstWrappedDecember(now)) return null;

  return (
    <Link
      href="/wrapped"
      className={cn(
        'relative flex items-center gap-2 rounded-sm border border-pcnGreen-400 bg-pcnGreen/[0.08] px-3 py-1.5 font-mono text-xs outline-hidden focus-visible:ring-1 focus-visible:ring-pcnGreen',
        className,
      )}
    >
      <FeaturedShine className="rounded-[inherit]" />
      <Rewind aria-hidden className="size-3.5 shrink-0 text-pcnGreen" strokeWidth={1.75} />
      <span className="featured-text">Wrapped {defaultWrappedYear(now)}</span>
      <span className="ml-auto shrink-0 text-pcnGreen-700">ver →</span>
    </Link>
  );
};
