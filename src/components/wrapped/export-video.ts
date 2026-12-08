import { EXPORT_FORMAT_NAMES, EXPORT_FORMATS } from '@/lib/wrapped/export';

// The entrance of a screen of the wrapped as a video. The frames are asked from the export route
// (`?t=` milliseconds in), a few at a time, drawn on a canvas and encoded as an H.264 MP4 here in
// the browser. The last frame, which is the image of the screen, stays still for the rest of the
// video: how long the whole video is, entrance included, is chosen among `VIDEO_SECONDS`, and an
// entrance with more frames than that is kept whole. Every frame of a video says which video it
// is of (`&video=`), so the server draws them all from what it prepared for the first one and two
// videos of the same screen never share it.

export const VIDEO_FPS = 30;
/**
 * How long a video can be asked to be, in seconds: the entrance and the last frame still after
 * it. Three fixed lengths and not any number: each is chosen with one tap and each is tested.
 */
export const VIDEO_SECONDS = [5, 10, 15] as const;
export type VideoSeconds = (typeof VIDEO_SECONDS)[number];
/** How long it is when nothing else is chosen. */
export const DEFAULT_VIDEO_SECONDS: VideoSeconds = 15;
/** How many frames are asked for at once: as many as the server draws at once. */
const PARALLEL = 2;
/**
 * How much of the progress is getting the frames of the entrance; the rest is putting the video
 * together, the still frames too.
 */
const FETCH_SHARE = 0.9;

/** Why a video could not be made, and whether trying again may make it. */
export class WrappedVideoError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = 'WrappedVideoError';
    this.retryable = retryable;
  }
}

let support: Promise<boolean> | undefined;

/** Whether this browser can encode the videos: it has a VideoEncoder that does H.264. */
export const canRecordWrappedVideo = () =>
  (support ??= (async () => {
    if (typeof VideoEncoder === 'undefined') return false;
    try {
      const { canEncodeVideo, QUALITY_HIGH } = await import('mediabunny');
      const answers = await Promise.all(
        EXPORT_FORMAT_NAMES.map((format) => {
          const { width, height } = EXPORT_FORMATS[format];
          return canEncodeVideo('avc', { width, height, bitrate: QUALITY_HIGH });
        }),
      );
      return answers.every(Boolean);
    } catch {
      return false;
    }
  })());

/** The instants, in milliseconds, of the frames of an entrance: the last is its end. */
export const frameTimes = (entranceMs: number) =>
  Array.from({ length: Math.ceil((entranceMs * VIDEO_FPS) / 1000) + 1 }, (_, index) =>
    Math.min(entranceMs, Math.round((index * 1000) / VIDEO_FPS)),
  );

const fetchFrame = async (path: string, video: string, at: number, signal: AbortSignal) => {
  let response: Response;
  let blob: Blob;
  try {
    response = await fetch(`${path}?t=${at}&video=${video}`, { signal });
    blob = await response.blob();
  } catch (error) {
    // The connection was cut: the same request may go through next time.
    throw new WrappedVideoError(`Frame ${at}: ${String(error)}`, true);
  }
  // An error of the server may be of the moment (a 503 is the server no longer having what it
  // prepared for this video: a new one will do); anything else (a 404) will answer the same.
  if (!response.ok) {
    throw new WrappedVideoError(`Frame ${at}: ${response.status}`, response.status >= 500);
  }
  const entrance = response.headers.get('X-Wrapped-Entrance-Ms');
  return { blob, entranceMs: entrance === null ? NaN : Number(entrance) };
};

/**
 * The video of the screen whose image is at `path`: the entrance, then its last frame still
 * until the end. It has `seconds` × 30 frames, unless the entrance has more frames than that:
 * then it has the frames of the entrance, with no still frames. `onProgress` gets how far it is,
 * from 0 to 1: the frames of the entrance received over their total, then the video being put
 * together, the still frames counted. It never goes back and is 1 only when the video is whole.
 */
export async function recordWrappedVideo(
  path: string,
  onProgress: (_fraction: number) => void = () => {},
  signal?: AbortSignal,
  seconds: VideoSeconds = DEFAULT_VIDEO_SECONDS,
): Promise<Blob> {
  const stop = new AbortController();
  signal?.addEventListener('abort', () => stop.abort());

  // Which video this is, for the server: one of its own for every attempt.
  const video = crypto.randomUUID();
  // The first frame says how long the entrance is.
  const first = await fetchFrame(path, video, 0, stop.signal);
  if (!Number.isFinite(first.entranceMs) || first.entranceMs < 0) {
    throw new WrappedVideoError('The first frame does not say how long the entrance is', false);
  }
  const times = frameTimes(first.entranceMs);
  const count = times.length;
  // The video has `seconds` × 30 frames: the ones the entrance does not fill are its last frame
  // still. An entrance with as many frames leaves none; one with more frames leaves none either,
  // and the video has the frames of the entrance.
  const still = Math.max(0, seconds * VIDEO_FPS - count);
  let received = 1;
  let encoded = 0;
  // Putting it together is a step for each frame, moving or still, and one more to close the file.
  const report = () =>
    onProgress(
      (received / count) * FETCH_SHARE + (encoded / (count + still + 1)) * (1 - FETCH_SHARE),
    );
  report();

  const blobs = [first.blob, ...new Array<Blob>(count - 1)];
  let next = 1;
  try {
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        while (next < count) {
          const index = next++;
          blobs[index] = (await fetchFrame(path, video, times[index], stop.signal)).blob;
          received++;
          report();
        }
      }),
    );
  } catch (error) {
    // One frame failed: the ones still on their way are not needed.
    stop.abort();
    throw error;
  }

  // The file being written, until it is whole: what a failure has to let go of.
  let unfinished: { cancel: () => Promise<void> } | undefined;
  // The first frame, decoded before the file is started, until it is drawn: what a failure in
  // between has to close.
  let firstBitmap: ImageBitmap | undefined;
  try {
    const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH } =
      await import('mediabunny');
    firstBitmap = await createImageBitmap(blobs[0]);
    const { width, height } = firstBitmap;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { alpha: false })!;
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    unfinished = output;
    const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
    output.addVideoTrack(source, { frameRate: VIDEO_FPS });
    await output.start();

    // Writes the canvas as the next frame of the video, unless the video was dropped.
    const write = async () => {
      if (stop.signal.aborted) throw new Error('Aborted');
      await source.add(encoded / VIDEO_FPS, 1 / VIDEO_FPS);
      encoded++;
      report();
    };
    for (const blob of blobs) {
      if (stop.signal.aborted) throw new Error('Aborted');
      const bitmap = firstBitmap ?? (await createImageBitmap(blob));
      // From here on it is closed as every other frame: once drawn, or when drawing it fails.
      firstBitmap = undefined;
      try {
        context.drawImage(bitmap, 0, 0);
      } finally {
        bitmap.close();
      }
      await write();
    }
    // The canvas keeps the last frame: it is written again, with nothing asked from the server,
    // until the video is as long as it was asked to be.
    for (let written = 0; written < still; written++) await write();
    // Dropped while the last frame was being written: the file is cancelled, not closed.
    if (stop.signal.aborted) throw new Error('Aborted');
    await output.finalize();
    unfinished = undefined;
    encoded++;
    report();
    return new Blob([target.buffer!], { type: 'video/mp4' });
  } catch (error) {
    // Dropped or failed halfway: the first frame is closed if it never got to be drawn, and
    // the encoder is released, whatever it says about that.
    firstBitmap?.close();
    await unfinished?.cancel().catch(() => {});
    // The browser could not decode a frame or encode the video: it won't the next time either.
    throw new WrappedVideoError(`Encoding: ${String(error)}`, false);
  }
}

/** Records the video and hands it to the browser as a download. */
export async function downloadWrappedVideo(
  path: string,
  fileName: string,
  onProgress?: (_fraction: number) => void,
  signal?: AbortSignal,
  seconds?: VideoSeconds,
) {
  const blob = await recordWrappedVideo(path, onProgress, signal, seconds);
  if (signal?.aborted) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
