import { cn } from '@/lib/utils';

/**
 * The light that crosses a featured entry (`featured-shine` in globals.css), clipped to the box of
 * its closest positioned parent so the band never shows outside it.
 */
export const FeaturedShine = ({ className }: { className?: string }) => (
  <span
    aria-hidden
    className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
  >
    <span className="featured-shine" />
  </span>
);
