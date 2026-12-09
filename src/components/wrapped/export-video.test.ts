import {
  DEFAULT_VIDEO_SECONDS,
  frameTimes,
  recordWrappedVideo,
  VIDEO_FPS,
  VIDEO_SECONDS,
  WrappedVideoError,
} from './export-video';

// The browser side of the video: which frames are asked for, how many at once, how many frames
// the video has, the still ones too, how far it says it is and what kind of failure each one is.
// The encoder is replaced by one that only counts.

const added: number[] = [];
let failEncoding = false;
/** The frame, by its place, that the browser cannot decode. */
let failDecodingAt = -1;
/** Whether the file cannot be started, once the first frame is decoded. */
let failStart = false;
/** Every frame decoded, in order, with whether it was closed. */
const bitmaps: { close: jest.Mock }[] = [];
/** Every file started, with what was done to it at the end. */
const outputs: { finalize: jest.Mock; cancel: jest.Mock }[] = [];
let failCancel = false;
/** What runs as each frame is written, for a test to drop the video halfway. */
let onAdd = () => {};

jest.mock('mediabunny', () => ({
  QUALITY_HIGH: 'high',
  canEncodeVideo: jest.fn(async () => true),
  BufferTarget: class {
    buffer = new ArrayBuffer(8);
  },
  Mp4OutputFormat: class {},
  Output: class {
    addVideoTrack = jest.fn();
    start = jest.fn(async () => {
      if (failStart) throw new Error('cannot start');
    });
    finalize = jest.fn(async () => {});
    cancel = jest.fn(async () => {
      if (failCancel) throw new Error('already closed');
    });

    constructor() {
      outputs.push(this);
    }
  },
  CanvasSource: class {
    async add(timestamp: number) {
      if (failEncoding) throw new Error('encoder closed');
      added.push(timestamp);
      onAdd();
    }
  },
}));

const PATH = '/wrapped/2026/export/5/story';

/** The times asked for, in order, and how many requests were open at once at most. */
let asked: number[] = [];
/** Which video each request said it was of. */
let videos: (string | null)[] = [];
let open = 0;
let mostOpen = 0;
/** How many requests were still open when each one was made. */
let openBefore: number[] = [];
/** What the route answers for a time: a status, or a throw for a cut connection. */
let answer: (_at: number) => number | 'cut' = () => 200;
/** How long the route says the entrance is. */
let entranceMs = 1000;

const drawImage = jest.fn();

beforeEach(() => {
  added.length = 0;
  failEncoding = false;
  failDecodingAt = -1;
  failStart = false;
  bitmaps.length = 0;
  outputs.length = 0;
  failCancel = false;
  onAdd = () => {};
  asked = [];
  videos = [];
  open = 0;
  mostOpen = 0;
  openBefore = [];
  answer = () => 200;
  entranceMs = 1000;
  drawImage.mockReset();
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    expect(url.startsWith(`${PATH}?t=`)).toBe(true);
    const query = new URLSearchParams(url.split('?')[1]);
    expect([...query.keys()]).toEqual(['t', 'video']);
    const at = Number(query.get('t'));
    asked.push(at);
    videos.push(query.get('video'));
    openBefore.push(open);
    open++;
    mostOpen = Math.max(mostOpen, open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open--;
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const status = answer(at);
    if (status === 'cut') throw new TypeError('Failed to fetch');
    return {
      ok: status === 200,
      status,
      headers: new Headers({ 'X-Wrapped-Entrance-Ms': String(entranceMs) }),
      // The frame says which instant it is of, for a test to see the order they are drawn in.
      blob: async () => Object.assign(new Blob([`frame ${at}`]), { at }),
    } as unknown as Response;
  }) as typeof fetch;
  Object.assign(global, {
    createImageBitmap: jest.fn(async () => {
      const place = jest.mocked(createImageBitmap).mock.calls.length - 1;
      if (place === failDecodingAt) throw new Error('not a picture');
      const bitmap = { width: 1080, height: 1920, close: jest.fn() };
      bitmaps.push(bitmap);
      return bitmap;
    }),
    OffscreenCanvas: class {
      getContext() {
        return { drawImage };
      }
    },
  });
});

describe('frameTimes', () => {
  it('are 30 a second from 0, with the end of the entrance as the last', () => {
    expect(frameTimes(100)).toEqual([0, 33, 67, 100]);
    expect(frameTimes(120)).toEqual([0, 33, 67, 100, 120]);
    expect(frameTimes(0)).toEqual([0]);
    expect(frameTimes(1140)).toHaveLength(Math.ceil(1140 * 0.03) + 1);
  });
});

describe('recordWrappedVideo', () => {
  it('asks for every frame of the entrance once: the first alone, then the rest two at a time', async () => {
    await recordWrappedVideo(PATH);
    expect(asked[0]).toBe(0);
    // Alone: the second one is asked for with the first already answered.
    expect(openBefore.slice(0, 2)).toEqual([0, 0]);
    expect([...asked].sort((a, b) => a - b)).toEqual(frameTimes(1000));
    expect(mostOpen).toBe(2);
  });

  it('says in every frame which video it is of: an id of its own, another for the next video', async () => {
    await recordWrappedVideo(PATH);
    const first = videos[0]!;
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(videos).toHaveLength(frameTimes(1000).length);
    expect(new Set(videos)).toEqual(new Set([first]));

    videos = [];
    await recordWrappedVideo(PATH);
    expect(new Set(videos).size).toBe(1);
    expect(videos[0]).not.toBe(first);
  });

  it('can be 5, 10 or 15 seconds long, and has the 450 frames of 15 seconds when nothing is chosen', async () => {
    expect(VIDEO_SECONDS).toEqual([5, 10, 15]);
    expect(DEFAULT_VIDEO_SECONDS).toBe(15);
    await recordWrappedVideo(PATH);
    expect(added).toHaveLength(15 * VIDEO_FPS);
  });

  it.each(VIDEO_SECONDS)(
    'is an MP4 of exactly %i seconds: every frame of the entrance in order at 30 a second, then the last one still, with only the frames of the entrance asked from the server and drawn',
    async (seconds) => {
      const blob = await recordWrappedVideo(PATH, undefined, undefined, seconds);
      expect(blob.type).toBe('video/mp4');
      expect(added).toHaveLength(seconds * 30);
      added.forEach((timestamp, index) => expect(timestamp).toBeCloseTo(index / 30));
      // Only the entrance is asked for and drawn: the still frames are the canvas as its last
      // frame left it.
      const frames = frameTimes(1000).length;
      expect(asked).toHaveLength(frames);
      expect(drawImage).toHaveBeenCalledTimes(frames);
      // In order, however they arrived.
      const decoded = jest
        .mocked(createImageBitmap)
        .mock.calls.map(([blob]) => (blob as Blob & { at: number }).at);
      expect(decoded).toEqual(frameTimes(1000));
    },
  );

  it('has no still frames when an entrance of 5000 ms has one frame more than a video of 5 s: 151 frames, all asked for and drawn', async () => {
    entranceMs = 5000;
    const frames = frameTimes(entranceMs).length;
    expect(frames).toBe(151);
    expect(frames).toBe(5 * VIDEO_FPS + 1);
    await recordWrappedVideo(PATH, undefined, undefined, 5);
    expect(added).toHaveLength(151);
    // All 151 are drawn from the entrance: not one repeats the last.
    expect(asked).toHaveLength(151);
    expect(drawImage).toHaveBeenCalledTimes(151);
    expect(added.length - drawImage.mock.calls.length).toBe(0);
  });

  it('has no still frames when the entrance has more frames than the video: the 181 of 6000 ms against the 150 of 5 s are all asked for, drawn and written', async () => {
    entranceMs = 6000;
    const frames = frameTimes(entranceMs).length;
    expect(frames).toBe(181);
    expect(frames).toBeGreaterThan(5 * VIDEO_FPS);
    await recordWrappedVideo(PATH, undefined, undefined, 5);
    // Every frame is one of the entrance, and none is taken away to fit the 5 seconds.
    expect(added).toHaveLength(frames);
    expect(asked).toHaveLength(frames);
    expect(drawImage).toHaveBeenCalledTimes(frames);
    expect(added.at(-1)).toBeCloseTo((frames - 1) / VIDEO_FPS);
  });

  it('has no still frames when the entrance has exactly as many frames as the video: the 150 of 4950 ms against 5 s', async () => {
    entranceMs = 4950;
    const frames = frameTimes(entranceMs).length;
    expect(frames).toBe(5 * VIDEO_FPS);
    expect(frames).toBe(150);
    await recordWrappedVideo(PATH, undefined, undefined, 5);
    expect(added).toHaveLength(150);
    // All 150 are drawn from the entrance: not one repeats the last.
    expect(asked).toHaveLength(150);
    expect(drawImage).toHaveBeenCalledTimes(150);
    expect(added.length - drawImage.mock.calls.length).toBe(0);
  });

  it('has one still frame when the entrance has one frame less than the video: the 149 of 4920 ms against 5 s', async () => {
    entranceMs = 4920;
    const frames = frameTimes(entranceMs).length;
    expect(frames).toBe(5 * VIDEO_FPS - 1);
    expect(frames).toBe(149);
    await recordWrappedVideo(PATH, undefined, undefined, 5);
    expect(added).toHaveLength(150);
    // 149 are drawn from the entrance, and the last of them is written once more.
    expect(asked).toHaveLength(149);
    expect(drawImage).toHaveBeenCalledTimes(149);
    expect(added.length - drawImage.mock.calls.length).toBe(1);
  });

  it.each(VIDEO_SECONDS)(
    'says how far a video of %i seconds is, once for every frame received, every frame written, the still ones too, and the file: it starts above 0, always grows, is nine tenths with every frame received and is 1 only at the end',
    async (seconds) => {
      const seen: number[] = [];
      await recordWrappedVideo(PATH, (fraction) => seen.push(fraction), undefined, seconds);
      const frames = frameTimes(1000).length;
      // Once for every frame received, once for every frame written and once for the file.
      expect(seen).toHaveLength(frames + seconds * VIDEO_FPS + 1);
      expect([...seen].sort((a, b) => a - b)).toEqual(seen);
      expect(new Set(seen).size).toBe(seen.length);
      expect(seen[0]).toBeGreaterThan(0);
      expect(seen.at(-1)).toBe(1);
      expect(seen.filter((fraction) => fraction >= 1)).toHaveLength(1);
      // With every frame here it is nine tenths of the way: the rest is the video itself.
      expect(seen[frames - 1]).toBeCloseTo(0.9, 5);
      // With the entrance written the still frames are still to go.
      const total = seconds * VIDEO_FPS + 1;
      expect(seen[2 * frames - 1]).toBeCloseTo(0.9 + (frames / total) * 0.1, 5);
      expect(seen.at(-2)).toBeCloseTo(0.9 + ((total - 1) / total) * 0.1, 5);
    },
  );

  const failure = async () => {
    try {
      await recordWrappedVideo(PATH);
    } catch (error) {
      return error as WrappedVideoError;
    }
    throw new Error('It did not fail');
  };

  it.each([
    ['a frame answers with an error of the server', (at: number) => (at === 100 ? 500 : 200)],
    [
      'a frame answers that the server no longer has what it prepared for the video, which has to start again',
      (at: number) => (at === 100 ? 503 : 200),
    ],
    ['the connection is cut', (at: number) => (at === 100 ? ('cut' as const) : 200)],
    ['the connection is cut on the first frame', () => 'cut' as const],
  ])(
    'fails in a way that trying again may fix, with no frame written, when %s',
    async (_name, respond) => {
      answer = respond;
      const error = await failure();
      expect(error).toBeInstanceOf(WrappedVideoError);
      expect(error.retryable).toBe(true);
      expect(added).toHaveLength(0);
    },
  );

  it.each([
    ['the route is not found', (at: number) => (at === 0 ? 404 : 200)],
    ['a frame is not found', (at: number) => (at === 100 ? 404 : 200)],
    ['the request is refused', () => 403],
  ])('fails for good when %s', async (_name, respond) => {
    answer = respond;
    const error = await failure();
    expect(error).toBeInstanceOf(WrappedVideoError);
    expect(error.retryable).toBe(false);
  });

  it('stops asking for frames once one has failed', async () => {
    answer = (at) => (at === 100 ? 500 : 200);
    await failure();
    expect(asked.length).toBeLessThan(frameTimes(1000).length);
  });

  it('fails for good when the browser cannot encode once it has started, with every frame already asked for', async () => {
    failEncoding = true;
    const error = await failure();
    expect(error).toBeInstanceOf(WrappedVideoError);
    expect(error.retryable).toBe(false);
    expect(asked).toHaveLength(frameTimes(1000).length);
  });

  it('closes the file when the video is whole, and cancels nothing', async () => {
    await recordWrappedVideo(PATH);
    expect(outputs).toHaveLength(1);
    expect(outputs[0].finalize).toHaveBeenCalledTimes(1);
    expect(outputs[0].cancel).not.toHaveBeenCalled();
  });

  it('lets the encoder go when it cannot encode the first frame: the file is cancelled, not closed', async () => {
    failEncoding = true;
    const error = await failure();
    expect(error.message).toContain('encoder closed');
    expect(outputs).toHaveLength(1);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('fails for good and lets the encoder go when the fourth frame cannot be decoded: three frames written, the file cancelled and not closed', async () => {
    failDecodingAt = 3;
    const error = await failure();
    expect(error.retryable).toBe(false);
    expect(error.message).toContain('not a picture');
    expect(added).toHaveLength(3);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('fails, stops writing frames and lets the encoder go when the video is dropped while it is being put together', async () => {
    const control = new AbortController();
    onAdd = () => added.length === 5 && control.abort();
    await expect(recordWrappedVideo(PATH, undefined, control.signal)).rejects.toBeInstanceOf(
      WrappedVideoError,
    );
    expect(added).toHaveLength(5);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('fails, stops writing frames and lets the encoder go when the video is dropped while the still frames are written', async () => {
    const control = new AbortController();
    const frames = frameTimes(1000).length;
    onAdd = () => added.length === frames + 10 && control.abort();
    await expect(recordWrappedVideo(PATH, undefined, control.signal)).rejects.toBeInstanceOf(
      WrappedVideoError,
    );
    // It stops right there: not one more frame is written.
    expect(added).toHaveLength(frames + 10);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it.each([
    ['the last still frame of a video of 15 s', 1000, 15, 15 * VIDEO_FPS],
    ['the last frame of an entrance that leaves no still frames in 5 s', 4950, 5, 150],
  ] as const)(
    'fails and lets the encoder go when the video is dropped while its last frame is written, %s: every frame written, the file cancelled and not closed',
    async (_name, entrance, seconds, frames) => {
      entranceMs = entrance;
      const control = new AbortController();
      onAdd = () => added.length === frames && control.abort();
      await expect(
        recordWrappedVideo(PATH, undefined, control.signal, seconds),
      ).rejects.toBeInstanceOf(WrappedVideoError);
      expect(added).toHaveLength(frames);
      expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
      expect(outputs[0].finalize).not.toHaveBeenCalled();
    },
  );

  it('closes every frame decoded once, the first too, when the video is whole', async () => {
    await recordWrappedVideo(PATH);
    expect(bitmaps).toHaveLength(frameTimes(1000).length);
    for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the first', 0],
    ['the fourth', 3],
  ])(
    'closes once the frame that cannot be drawn, %s, and the ones before it: it fails for good with only those decoded and written and the file cancelled, not closed',
    async (_name, place) => {
      drawImage.mockImplementation(() => {
        if (drawImage.mock.calls.length === place + 1) throw new Error('cannot draw');
      });
      const error = await failure();
      expect(error.retryable).toBe(false);
      expect(error.message).toContain('cannot draw');
      expect(bitmaps).toHaveLength(place + 1);
      for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledTimes(1);
      expect(added).toHaveLength(place);
      expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
      expect(outputs[0].finalize).not.toHaveBeenCalled();
    },
  );

  it('closes the first frame, decoded and never drawn, when the file cannot be started: it fails for good with the file cancelled', async () => {
    failStart = true;
    const error = await failure();
    expect(error.retryable).toBe(false);
    expect(error.message).toContain('cannot start');
    expect(drawImage).not.toHaveBeenCalled();
    expect(bitmaps).toHaveLength(1);
    expect(bitmaps[0].close).toHaveBeenCalledTimes(1);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('fails with the error of the video, not with the one of cancelling it', async () => {
    failEncoding = true;
    failCancel = true;
    const error = await failure();
    expect(error).toBeInstanceOf(WrappedVideoError);
    expect(error.message).toContain('encoder closed');
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
  });

  it('fails for good, with no file to cancel, when the first frame cannot be decoded', async () => {
    failDecodingAt = 0;
    expect((await failure()).retryable).toBe(false);
    expect(outputs).toHaveLength(0);
  });

  it('fails for good when the first frame does not say how long the entrance is', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'X-Wrapped-Entrance-Ms': 'x' }),
      blob: async () => new Blob(['frame']),
    })) as unknown as typeof fetch;
    expect((await failure()).retryable).toBe(false);
  });
});
