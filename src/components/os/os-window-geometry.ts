// Window geometry shared by the PCN OS desktop and its windows. Kept out of the component
// files so editing them keeps Fast Refresh working instead of reloading the page.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a window can be snapped (see os-snap.ts): a half of the desktop or one of its quarters. */
export const SNAP_POSITIONS = [
  'left',
  'right',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const;
export type SnapPosition = (typeof SNAP_POSITIONS)[number];

export const isSnapPosition = (value: unknown): value is SnapPosition =>
  (SNAP_POSITIONS as readonly unknown[]).includes(value);

export interface OsWindowState extends Rect {
  id: string;
  /** URL the iframe was created with. It never changes, so the iframe never reloads on re-render. */
  src: string;
  /** Current location inside the window, reported by the embedded page. */
  path: string;
  title: string | null;
  minimized: boolean;
  maximized: boolean;
  /** Snapped to a half or a quarter of the desktop; moving or resizing it un-snaps it. */
  snap?: SnapPosition | null;
}

export type ClampMode = 'move' | 'resize';

export const MIN_WINDOW_WIDTH = 420;
export const MIN_WINDOW_HEIGHT = 280;
