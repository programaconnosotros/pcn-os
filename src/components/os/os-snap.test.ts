import { MIN_WINDOW_WIDTH, type OsWindowState } from './os-window-geometry';
import {
  SNAP_GAP,
  clampDivider,
  quarterRect,
  quartersFit,
  resolveSnap,
  snapCornerSize,
  snapRect,
  snapZoneAt,
  snappedPair,
  splitRects,
} from './os-snap';

const area = { x: 0, y: 28, w: 1600, h: 800 };

const win = (id: string, extra: Partial<OsWindowState> = {}): OsWindowState => ({
  id,
  src: '/',
  path: '/',
  title: null,
  minimized: false,
  maximized: false,
  x: 100,
  y: 28,
  w: 800,
  h: 800,
  ...extra,
});

describe('snapZoneAt', () => {
  it('snaps at the side edges and maximizes against the menu bar', () => {
    expect(snapZoneAt(0, 400, area)).toBe('left');
    expect(snapZoneAt(16, 400, area)).toBe('left');
    expect(snapZoneAt(1599, 400, area)).toBe('right');
    expect(snapZoneAt(800, 10, area)).toBe('top');
    expect(snapZoneAt(800, 400, area)).toBeNull();
  });

  it('takes a bottom quarter when a side edge is near the bottom', () => {
    const corner = snapCornerSize(area);
    expect(snapZoneAt(0, area.y + area.h - corner, area)).toBe('bottom-left');
    // Below the desktop, beside the dock.
    expect(snapZoneAt(1599, 850, area)).toBe('bottom-right');
    expect(snapZoneAt(0, area.y + area.h - corner - 1, area)).toBe('left');
  });

  it('keeps the half for a top-aligned window dragged sideways by its title bar', () => {
    const titleBar = area.y + 14;
    expect(snapZoneAt(0, titleBar, area)).toBe('left');
    expect(snapZoneAt(1599, titleBar, area)).toBe('right');
    expect(snapZoneAt(0, area.y + 3, area)).toBe('left');
  });

  it('takes a top quarter against the menu bar near a side', () => {
    const corner = snapCornerSize(area);
    expect(snapZoneAt(0, 10, area)).toBe('top-left');
    expect(snapZoneAt(60, area.y, area)).toBe('top-left');
    expect(snapZoneAt(1550, 10, area)).toBe('top-right');
    expect(snapZoneAt(corner, 10, area)).toBe('top-left');
    expect(snapZoneAt(corner + 1, 10, area)).toBe('top');
  });

  it('never snaps along the bottom edge alone, where the dock is', () => {
    expect(snapZoneAt(800, 850, area)).toBeNull();
    expect(snapZoneAt(100, 850, area)).toBeNull();
  });

  it('scales the corners with the desktop, within limits', () => {
    expect(snapCornerSize(area)).toBe(Math.round(800 / 7));
    expect(snapCornerSize({ ...area, h: 300 })).toBe(80);
    expect(snapCornerSize({ ...area, h: 2000 })).toBe(140);
  });
});

describe('quarterRect', () => {
  it('splits the desktop in four with the same gap as the halves', () => {
    const half = 800 - SNAP_GAP / 2;
    const quarterH = 400 - SNAP_GAP / 2;
    expect(quarterRect('top-left', area)).toEqual({ x: 0, y: 28, w: half, h: quarterH });
    expect(quarterRect('bottom-right', area)).toEqual({
      x: 800 + SNAP_GAP / 2,
      y: 28 + quarterH + SNAP_GAP,
      w: half,
      h: quarterH,
    });
    const bottom = quarterRect('bottom-left', area);
    expect(bottom.y + bottom.h).toBe(area.y + area.h);
  });
});

describe('resolveSnap', () => {
  it('maximizes at the top, without a snap position', () => {
    expect(resolveSnap('top', area, [win('a')], ['a'], 'a')).toEqual({
      position: null,
      rect: area,
    });
  });

  it('takes a quarter for a corner', () => {
    expect(resolveSnap('top-right', area, [win('a')], ['a'], 'a')).toEqual({
      position: 'top-right',
      rect: quarterRect('top-right', area),
    });
  });

  it('on a desktop too short for quarters, maximizes at a top corner and halves at a bottom one', () => {
    const short = { ...area, w: 1366, h: 600 - area.y - 60 };
    expect(quartersFit(short)).toBe(false);
    const top = snapZoneAt(10, 10, short);
    expect(top).toBe('top-left');
    expect(resolveSnap(top!, short, [win('a')], ['a'], 'a')).toEqual({
      position: null,
      rect: short,
    });
    const bottom = snapZoneAt(1365, short.y + short.h - 5, short);
    expect(bottom).toBe('bottom-right');
    expect(resolveSnap(bottom!, short, [win('a')], ['a'], 'a')).toEqual({
      position: 'right',
      rect: splitRects(short).right,
    });
  });
});

describe('splitRects', () => {
  it('splits the desktop in two halves with a gap between them', () => {
    const { left, right } = splitRects(area);
    expect(left).toEqual({ x: 0, y: 28, w: 800 - SNAP_GAP / 2, h: 800 });
    expect(right).toEqual({ x: 800 + SNAP_GAP / 2, y: 28, w: 800 - SNAP_GAP / 2, h: 800 });
    expect(left.w + SNAP_GAP + right.w).toBe(area.w);
  });

  it('never makes a half narrower than a window can be', () => {
    expect(clampDivider(10, area)).toBe(MIN_WINDOW_WIDTH + SNAP_GAP / 2);
    expect(clampDivider(1590, area)).toBe(1600 - MIN_WINDOW_WIDTH - SNAP_GAP / 2);
    expect(splitRects(area, 0).left.w).toBe(MIN_WINDOW_WIDTH);
  });
});

describe('snapRect', () => {
  it('takes half the desktop when nothing else is snapped', () => {
    expect(snapRect('right', area, [win('a')], ['a'], 'a')).toEqual(splitRects(area).right);
  });

  it('fills what the window snapped to the other side leaves', () => {
    const left = win('a', { x: 0, w: 1000 - SNAP_GAP / 2, snap: 'left' });
    const rect = snapRect('right', area, [left, win('b')], ['a', 'b'], 'b');
    expect(rect.x).toBe(1000 + SNAP_GAP / 2);
    expect(rect.x + rect.w).toBe(1600);
  });

  it('ignores minimized windows on the other side', () => {
    const left = win('a', { x: 0, w: 1000, snap: 'left', minimized: true });
    expect(snapRect('right', area, [left, win('b')], ['a', 'b'], 'b')).toEqual(
      splitRects(area).right,
    );
  });
});

describe('snappedPair', () => {
  it('finds two windows that meet at the divider', () => {
    const { left, right } = splitRects(area);
    const a = win('a', { ...left, snap: 'left' });
    const b = win('b', { ...right, snap: 'right' });
    expect(snappedPair([a, b], ['a', 'b'])).toEqual({ left: a, right: b, dividerX: 800 });
  });

  it('is null without both sides or when they no longer meet', () => {
    const { left, right } = splitRects(area);
    const a = win('a', { ...left, snap: 'left' });
    expect(snappedPair([a], ['a'])).toBeNull();
    const far = win('b', { ...right, x: right.x + 100, snap: 'right' });
    expect(snappedPair([a, far], ['a', 'b'])).toBeNull();
  });

  it('leaves quarters out of the shared divider', () => {
    const { right } = splitRects(area);
    const quarter = win('a', { ...quarterRect('top-left', area), snap: 'top-left' });
    const b = win('b', { ...right, snap: 'right' });
    expect(snappedPair([quarter, b], ['a', 'b'])).toBeNull();
  });
});
