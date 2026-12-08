// The frames of a video are asked for one by one, each in its own request, and what they share
// is costly: loading the screens and the photos, and fitting the screen into the image. That
// part is kept here between requests, so it is done once for a video and not once for a frame.
// It is also what makes a video one thing: every frame is drawn from what its first one
// prepared, so a frame that finds nothing kept is not drawn from something else.

/**
 * Long enough for the slowest video. After it nothing is built again: the video has to start
 * again.
 */
const KEEP_MS = 5 * 60_000;
/** Videos being made at once that keep their part; one more drops the oldest. */
const MOST = 4;

const kept = new Map<string, { value: Promise<unknown>; until: number }>();

const forgetOld = () => {
  const now = Date.now();
  for (const [key, { until }] of kept) if (until <= now) kept.delete(key);
};

/**
 * What `build` gives, kept for the frames of the video `key` to come. The first frame of a video
 * asks for it, so every video is made from the data of its moment. A build that fails or gives
 * null is not kept.
 */
export function keepForFrames<Value>(
  key: string,
  build: () => Promise<Value | null>,
): Promise<Value | null> {
  forgetOld();
  const now = Date.now();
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
 * What was kept for the video `key`, or undefined when it no longer is: too long has passed, or
 * newer videos pushed it out. That video has to start again; nothing is built in its place.
 */
export function keptForFrames<Value>(key: string): Promise<Value | null> | undefined {
  forgetOld();
  return kept.get(key)?.value as Promise<Value | null> | undefined;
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
