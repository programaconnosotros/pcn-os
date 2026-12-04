'use client';

import { Download } from 'lucide-react';
import { EXPORT_FORMAT_NAMES, exportFileName, exportPath, formatSize } from '@/lib/wrapped/export';
import type { WrappedScreen } from '@/lib/wrapped/screens';

type Props = {
  year: number;
  /** The place of the screen being shown, from 1. */
  position: number;
  kind: WrappedScreen['kind'];
  open: boolean;
  onOpenChange: (_open: boolean) => void;
};

/**
 * What an admin downloads the screen being shown with, as an image for social networks. The
 * story marks everything inside `data-wrapped-export` as a control: touching it never moves the
 * story.
 */
export function WrappedExportMenu({ year, position, kind, open, onOpenChange }: Props) {
  return (
    <div data-wrapped-export className="relative flex">
      <button
        type="button"
        aria-label="Descargar imagen"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className={`cursor-pointer ${open ? 'text-pcnGreen' : 'hover:text-pcnGreen'}`}
      >
        <Download aria-hidden className="size-3.5" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-10 mt-2 flex w-[212px] flex-col border border-pcnGreen bg-black text-[12px]"
        >
          <div className="border-b border-[#262626] px-3 py-2 text-[#8a8a8a]">
            $ wrapped --export
          </div>
          {EXPORT_FORMAT_NAMES.map((format) => (
            <a
              key={format}
              role="menuitem"
              href={exportPath(year, position, format)}
              download={exportFileName(year, position, kind, format)}
              onClick={() => onOpenChange(false)}
              className="flex items-baseline justify-between gap-4 px-3 py-2 text-[#e5e5e5] hover:bg-pcnGreen/10 hover:text-pcnGreen"
            >
              <span>{format}</span>
              <span className="text-[#8a8a8a]">{formatSize(format)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
