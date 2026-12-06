// The frames of a video are asked for one by one, each in its own request, and what they share
// is costly: loading the screens and the photos, and fitting the screen into the image. That
// part is kept here between requests, so it is done once for a video and not once for a frame.
// It is only a saving: a request that finds nothing kept builds it again, and draws the same.

/** Long enough for the slowest video; after it, what is kept is built again. */
const KEEP_MS = 5 * 60_000;
/** Videos being made at once that keep their part; one more drops the oldest. */
const MOST = 4;

const kept = new Map<string, { value: Promise<unknown>; until: number }>();

/**
 * What `build` gives for `key`, kept from an earlier request unless `fresh` asks for it anew
 * (the first frame of a video does, so every video is made from the data of its moment). A
 * build that fails or gives null is not kept.
 */
export function keptForFrames<Value>(
  key: string,
  fresh: boolean,
  build: () => Promise<Value | null>,
): Promise<Value | null> {
  const now = Date.now();
  for (const [other, { until }] of kept) if (until <= now) kept.delete(other);
  const held = fresh ? undefined : kept.get(key);
  if (held) return held.value as Promise<Value | null>;

  const value = build();
  kept.delete(key);
  kept.set(key, { value, until: now + KEEP_MS });
  while (kept.size > MOST) kept.delete(kept.keys().next().value!);
  const drop = () => {
    if (kept.get(key)?.value === value) kept.delete(key);
  };
  value.then((built) => built === null && drop(), drop);
  return value;
}

/**
 * Frames being drawn at once in this process, whoever asks for them. The browser asks for a
 * few at a time, but two admins, or two tabs, add up; past this, a frame waits. In memory, for
 * the single process the site runs as, like the rate limit.
 */
const MOST_DRAWING = 2;

let drawing = 0;
const waiting: (() => void)[] = [];

/**
 * Runs `draw` when it is its turn: at most `MOST_DRAWING` run at once and the rest wait in the
 * order they came. A draw that fails gives its turn up like one that ends well.
 */
export async function inDrawingTurn<Value>(draw: () => Promise<Value>): Promise<Value> {
  if (drawing < MOST_DRAWING) drawing++;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await draw();
  } finally {
    // The turn goes straight to whoever has waited longest, or is left free.
    const next = waiting.shift();
    if (next) next();
    else drawing--;
  }
}

/** Forgets everything kept (for tests). */
export const forgetFrames = () => kept.clear();
