import { FeaturedShine } from '@/components/ui/featured-shine';
import { cn } from '@/lib/utils';
import type { OsProgram } from './programs';

/**
 * Terminal-style tile: black glass, green phosphor glyph, corner brackets on hover.
 * Used in the dock and the launcher; hover effects follow the closest `group` parent.
 */
export function ProgramIcon({
  program,
  running = false,
  className,
}: {
  program: Pick<OsProgram, 'icon' | 'featured'>;
  running?: boolean;
  className?: string;
}) {
  const Icon = program.icon;
  return (
    <span
      className={cn(
        'relative flex items-center justify-center rounded-md border bg-black/80 transition-all duration-200 ease-out',
        'group-hover:-translate-y-1 group-hover:border-pcnGreen group-hover:bg-black/90 group-hover:shadow-[0_0_18px_-2px_#04f4be99] group-hover:backdrop-blur-md group-active:scale-95',
        running ? 'border-pcnGreen-700 shadow-[0_0_10px_-4px_#04f4be]' : 'border-pcnGreen-300',
        className,
      )}
    >
      {/* Scanlines */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[repeating-linear-gradient(0deg,transparent_0,transparent_2px,rgba(4,244,190,0.06)_2px,rgba(4,244,190,0.06)_3px)]"
      />
      {/* Clipped on its own: the corner brackets below reach outside the tile. */}
      {program.featured && <FeaturedShine className="rounded-[inherit]" />}
      {/* Corner brackets */}
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-1 opacity-0 transition-opacity group-hover:opacity-100"
      >
        <span className="absolute top-0 left-0 size-2 border-t border-l border-pcnGreen" />
        <span className="absolute top-0 right-0 size-2 border-t border-r border-pcnGreen" />
        <span className="absolute bottom-0 left-0 size-2 border-b border-l border-pcnGreen" />
        <span className="absolute right-0 bottom-0 size-2 border-r border-b border-pcnGreen" />
      </span>
      <Icon
        className={cn(
          'relative size-1/2',
          // `featured-glyph` brings its own glow, which pulses with the strokes.
          program.featured
            ? 'featured-glyph'
            : 'text-pcnGreen-800 drop-shadow-[0_0_4px_#04f4be] transition-colors group-hover:text-pcnGreen',
        )}
        strokeWidth={1.75}
      />
    </span>
  );
}
