'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, Loader2, RotateCw } from 'lucide-react';
import { STANCE } from '@/app/(platform)/conversaciones/opiniones/opinion-timeline';
import {
  EXPORT_FORMAT_NAMES,
  exportFileName,
  exportPath,
  formatSize,
  type ExportFormat,
} from '@/lib/wrapped/export';
import type { WrappedScreen } from '@/lib/wrapped/screens';
import { canRecordWrappedVideo, downloadWrappedVideo, WrappedVideoError } from './export-video';

/** The video being made, or the last one that failed: one at a time. */
type Job = {
  position: number;
  format: ExportFormat;
  /** `retry`: trying again may make it. `failed`: it won't. */
  status: 'generating' | 'retry' | 'failed';
  percent: number;
};

/** Which video to make: of the screen in `position` (from 1), in `format`. */
type VideoAsked = { position: number; kind: WrappedScreen['kind']; format: ExportFormat };

/**
 * The video of the wrapped being made, for whoever shows the menu. It belongs to the story, not
 * to the menu: the menu is mounted again with every screen, and the video has to go on until it
 * is downloaded while the menu is closed and the story moves on. Only leaving the page drops it.
 * There is one at a time, whatever screen it is of.
 *
 * A failure is only drawn on the row of the screen its video was of, and it stays until a menu
 * that shows it is closed: one open on that screen (`position` is the screen being shown, from
 * 1). So a video that fails while the menu is closed, or while another screen is shown, is
 * still there when the menu is opened on its screen, and opening and closing the menu on
 * another screen takes nothing away. Asking for a new video puts it in its place. A failure
 * holds nothing: the rows of the other screens can be pressed, and "reintentar" too.
 */
export function useWrappedVideo(year: number | undefined, open: boolean, position: number) {
  const [canRecord, setCanRecord] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const recording = useRef<AbortController | null>(null);

  // Only whoever has the menu is asked about: finding out loads the encoder.
  useEffect(() => {
    if (year === undefined) return;
    let mounted = true;
    void canRecordWrappedVideo().then((can) => mounted && setCanRecord(can));
    return () => {
      mounted = false;
    };
  }, [year]);

  // Leaving the page drops the video being made.
  useEffect(() => () => recording.current?.abort(), []);

  // The screen the menu is on, for when it closes: only the closing itself clears anything.
  const shown = useRef(position);
  useEffect(() => {
    shown.current = position;
  }, [position]);

  // Closing the menu clears the failure it was showing: the one of the screen it was open on.
  // Never the failure of another screen, which nobody has seen, nor the video being made.
  useEffect(() => {
    if (open) return;
    setJob((current) =>
      current && current.status !== 'generating' && current.position === shown.current
        ? null
        : current,
    );
  }, [open]);

  const record = useCallback(
    async ({ position, kind, format }: VideoAsked) => {
      // One at a time: the rows are off meanwhile, and this holds whatever asks.
      if (year === undefined || recording.current) return;
      const control = new AbortController();
      recording.current = control;
      const mine = { position, format };
      setJob({ ...mine, status: 'generating', percent: 0 });
      try {
        await downloadWrappedVideo(
          exportPath(year, position, format),
          exportFileName(year, position, kind, format, 'mp4'),
          (fraction) => {
            // Whole only when the video is: until then it stops at 99.
            const percent = fraction >= 1 ? 100 : Math.min(99, Math.floor(fraction * 100));
            setJob((current) =>
              current?.status === 'generating'
                ? { ...current, percent: Math.max(current.percent, percent) }
                : current,
            );
          },
          control.signal,
        );
        if (!control.signal.aborted) setJob(null);
      } catch (error) {
        if (control.signal.aborted) return;
        const retryable = error instanceof WrappedVideoError && error.retryable;
        setJob({ ...mine, status: retryable ? 'retry' : 'failed', percent: 0 });
      } finally {
        if (recording.current === control) recording.current = null;
      }
    },
    [year],
  );

  return { canRecord, job, record };
}

export type WrappedVideo = ReturnType<typeof useWrappedVideo>;

type Props = {
  year: number;
  /** The place of the screen being shown, from 1. */
  position: number;
  kind: WrappedScreen['kind'];
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  /** The video being made, kept by the story (`useWrappedVideo`). */
  video: WrappedVideo;
};

/** The red of the wrapped: the one of the opinions against. */
const RED = STANCE.negativa.color;

const ROW = 'flex items-baseline justify-between gap-4 px-3 py-2';
const GROUP_TITLE = 'px-3 pt-2 text-[11px] text-[#0a8f73]';

/**
 * What an admin downloads the screen being shown with, for social networks: as an image or as
 * the video of its entrance, each as a post or a story. The video is made in the browser, so
 * the group is only there when the browser can encode it, and it is the story that keeps it
 * (`video`): this menu only shows how it is going and asks for one. The story marks everything
 * inside `data-wrapped-export` as a control: touching it never moves the story.
 */
export function WrappedExportMenu({ year, position, kind, open, onOpenChange, video }: Props) {
  const id = useId();
  const { canRecord, job, record } = video;

  const busy = job?.status === 'generating';

  return (
    <div data-wrapped-export className="relative flex">
      <button
        type="button"
        aria-label="Descargar"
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
          <div role="group" aria-labelledby={`${id}-image`} className="flex flex-col">
            <div id={`${id}-image`} className={GROUP_TITLE}>
              {'// imagen'}
            </div>
            {EXPORT_FORMAT_NAMES.map((format) => (
              <a
                key={format}
                role="menuitem"
                href={exportPath(year, position, format)}
                download={exportFileName(year, position, kind, format)}
                onClick={() => onOpenChange(false)}
                className={`${ROW} text-[#e5e5e5] hover:bg-pcnGreen/10 hover:text-pcnGreen`}
              >
                <span>{format}</span>
                <span className="text-[#8a8a8a]">{formatSize(format)}</span>
              </a>
            ))}
          </div>
          {canRecord && (
            <div
              role="group"
              aria-labelledby={`${id}-video`}
              className="flex flex-col border-t border-[#262626]"
            >
              <div id={`${id}-video`} className={GROUP_TITLE}>
                {'// video'}
              </div>
              {EXPORT_FORMAT_NAMES.map((format) => {
                const status =
                  job && job.position === position && job.format === format ? job.status : 'idle';
                // While a video is being made no other can start, on any screen; one that
                // failed for good can't be asked for again from the menu that says so.
                const disabled = busy || status === 'failed';
                return (
                  <button
                    key={format}
                    type="button"
                    role="menuitem"
                    disabled={disabled}
                    aria-busy={status === 'generating'}
                    onClick={() => void record({ position, kind, format })}
                    className={`${ROW} text-left ${
                      status === 'generating'
                        ? 'text-pcnGreen'
                        : disabled && status === 'idle'
                          ? 'text-[#e5e5e5] opacity-40'
                          : `text-[#e5e5e5] ${disabled ? '' : 'cursor-pointer hover:bg-pcnGreen/10 hover:text-pcnGreen'}`
                    }`}
                  >
                    <span>{format}</span>
                    {status === 'idle' && (
                      <span className="text-[#8a8a8a]">{formatSize(format)}</span>
                    )}
                    {status === 'generating' && (
                      <span className="flex items-center gap-1.5 self-center tabular-nums">
                        <Loader2 aria-hidden className="size-3.5 animate-spin text-pcnGreen" />
                        {job!.percent}%
                      </span>
                    )}
                    {status === 'retry' && (
                      <span
                        className="flex items-center gap-1.5 self-center"
                        style={{ color: RED }}
                      >
                        <RotateCw aria-hidden className="size-3.5" />
                        reintentar
                      </span>
                    )}
                    {status === 'failed' && <span style={{ color: RED }}>falló</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
