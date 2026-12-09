import type { WrappedScreen } from './screens';

// The images and the videos of the wrapped for social networks: what a format is and how its
// file and its address are named. Nothing here touches the server, so the menu can use it too.

// `header` says whether the image opens with the logo and the name of the community: a story
// does, a post starts at the screen and says which wrapped it is in its footer.
export const EXPORT_FORMATS = {
  post: { width: 1080, height: 1350, header: false },
  story: { width: 1080, height: 1920, header: true },
} as const;

export type ExportFormat = keyof typeof EXPORT_FORMATS;

export const EXPORT_FORMAT_NAMES = Object.keys(EXPORT_FORMATS) as ExportFormat[];

/** `1080×1350`, as the menu shows it. */
export const formatSize = (format: ExportFormat) =>
  `${EXPORT_FORMATS[format].width}×${EXPORT_FORMATS[format].height}`;

/**
 * `wrapped-2026-07-opiniones-story.png`: the year, the place of the screen and its name. The
 * video is named the same, as an `mp4`.
 */
export const exportFileName = (
  year: number,
  position: number,
  kind: WrappedScreen['kind'],
  format: ExportFormat,
  extension: 'png' | 'mp4' = 'png',
) => `wrapped-${year}-${String(position).padStart(2, '0')}-${kind}-${format}.${extension}`;

/** Where the image of the screen in `position` (from 1) is downloaded from. */
export const exportPath = (year: number, position: number, format: ExportFormat) =>
  `/wrapped/${year}/export/${position}/${format}`;
