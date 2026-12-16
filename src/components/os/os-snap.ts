// Snapping windows like a desktop OS: drag a window against the left or right edge of the screen
// and it takes that half; into a corner, that quarter; against the menu bar, it maximizes. Two
// windows snapped side by side share a divider that resizes both at once.

import {
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  type OsWindowState,
  type Rect,
  type SnapPosition,
} from './os-window-geometry';

export type { SnapPosition };
export type SnapSide = 'left' | 'right';
export type SnapCorner = Exclude<SnapPosition, SnapSide>;
export type SnapZone = SnapPosition | 'top';

/** How close to the edge of the screen the pointer has to get to snap. */
export const SNAP_EDGE = 16;
/** Space between two snapped windows, where the divider sits. */
export const SNAP_GAP = 8;

/**
 * How close to a corner the pointer counts as that corner: along the menu bar, how far from a
 * side; along a side edge, how far from the bottom. About a seventh of the desktop's height, so it
 * is easy to hit on a laptop and not too greedy on a large screen.
 */
export const snapCornerSize = (area: Rect) => Math.round(Math.max(80, Math.min(140, area.h / 7)));

/**
 * Where a window dragged with the pointer at (x, y) would snap, if anywhere. `area` is the
 * desktop between the menu bar and the dock. Against the menu bar near a side it takes that top
 * quarter, and elsewhere along the menu bar it maximizes. A side edge is that half, except near
 * the bottom, where it is the bottom quarter. A side edge high up stays a half: new windows open
 * at the top of the desktop, so their title bar is there when they are dragged sideways. The
 * bottom edge alone does nothing, so dragging over the dock never snaps.
 */
export const snapZoneAt = (x: number, y: number, area: Rect): SnapZone | null => {
  const corner = snapCornerSize(area);
  if (y <= area.y + 2) {
    if (x <= area.x + corner) return 'top-left';
    if (x >= area.x + area.w - 1 - corner) return 'top-right';
    return 'top';
  }
  const side: SnapSide | null =
    x <= area.x + SNAP_EDGE ? 'left' : x >= area.x + area.w - 1 - SNAP_EDGE ? 'right' : null;
  if (!side) return null;
  return y >= area.y + area.h - corner ? `bottom-${side}` : side;
};

/** Keeps a divider position so both halves stay at least the minimum window width. */
export const clampDivider = (x: number, area: Rect) =>
  Math.round(
    Math.max(
      area.x + MIN_WINDOW_WIDTH + SNAP_GAP / 2,
      Math.min(x, area.x + area.w - MIN_WINDOW_WIDTH - SNAP_GAP / 2),
    ),
  );

/** The two halves of the desktop split at `dividerX` (the middle of the gap). */
export const splitRects = (area: Rect, dividerX = area.x + area.w / 2) => {
  const divider = clampDivider(dividerX, area);
  const left: Rect = {
    x: area.x,
    y: area.y,
    w: divider - SNAP_GAP / 2 - area.x,
    h: area.h,
  };
  const rightX = divider + SNAP_GAP / 2;
  const right: Rect = { x: rightX, y: area.y, w: area.x + area.w - rightX, h: area.h };
  return { left, right };
};

/** The visible window snapped to `side` closest to the front, if any. */
const snappedTo = (windows: OsWindowState[], order: string[], side: SnapSide, except?: string) =>
  [...order]
    .reverse()
    .map((id) => windows.find((win) => win.id === id))
    .find((win) => win && win.id !== except && win.snap === side && !win.minimized) ?? null;

/**
 * The rect a window snapping to `side` takes. If another window is already snapped to the other
 * side, it fills what that one leaves, so the two meet at the same divider.
 */
export const snapRect = (
  side: SnapSide,
  area: Rect,
  windows: OsWindowState[],
  order: string[],
  id: string,
): Rect => {
  const other = snappedTo(windows, order, side === 'left' ? 'right' : 'left', id);
  const divider = other
    ? side === 'left'
      ? other.x - SNAP_GAP / 2
      : other.x + other.w + SNAP_GAP / 2
    : undefined;
  return splitRects(area, divider)[side];
};

/** The pair of windows snapped side by side, for the shared divider; null without both. */
export const snappedPair = (windows: OsWindowState[], order: string[]) => {
  const left = snappedTo(windows, order, 'left');
  const right = snappedTo(windows, order, 'right');
  if (!left || !right) return null;
  // Only when they actually meet (give or take the rounding of a screen resize).
  if (Math.abs(left.x + left.w + SNAP_GAP - right.x) > 3) return null;
  return { left, right, dividerX: left.x + left.w + SNAP_GAP / 2 };
};

/** Whether a quarter of the desktop would still fit a window of the minimum size. */
export const quartersFit = (area: Rect) =>
  (area.h - SNAP_GAP) / 2 >= MIN_WINDOW_HEIGHT && (area.w - SNAP_GAP) / 2 >= MIN_WINDOW_WIDTH;

/** One quarter of the desktop, with the same gap between quarters as between two halves. */
export const quarterRect = (corner: SnapCorner, area: Rect): Rect => {
  const [row, side] = corner.split('-') as ['top' | 'bottom', SnapSide];
  const column = splitRects(area)[side];
  const topH = Math.round(area.h / 2 - SNAP_GAP / 2);
  return row === 'top'
    ? { ...column, h: topH }
    : { ...column, y: area.y + topH + SNAP_GAP, h: area.h - topH - SNAP_GAP };
};

/**
 * What dropping a window on `zone` does: the position it is stored with (none when it maximizes)
 * and the rect it takes. On a desktop too short for a quarter, a top corner maximizes (as the rest
 * of the menu bar does) and a bottom corner takes that whole half.
 */
export const resolveSnap = (
  zone: SnapZone,
  area: Rect,
  windows: OsWindowState[],
  order: string[],
  id: string,
): { position: SnapPosition | null; rect: Rect } => {
  if (zone === 'top') return { position: null, rect: area };
  if (zone === 'left' || zone === 'right')
    return { position: zone, rect: snapRect(zone, area, windows, order, id) };
  if (!quartersFit(area)) {
    const fallback = zone.startsWith('top') ? 'top' : zone.endsWith('left') ? 'left' : 'right';
    return resolveSnap(fallback, area, windows, order, id);
  }
  return { position: zone, rect: quarterRect(zone, area) };
};
