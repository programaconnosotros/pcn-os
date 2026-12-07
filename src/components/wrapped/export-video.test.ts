import {
  frameTimes,
  HOLD_MS,
  recordWrappedVideo,
  VIDEO_FPS,
  WrappedVideoError,
} from './export-video';

// The browser side of the video: which frames are asked for, how many at once, how far it says
// it is and what kind of failure each one is. The encoder is replaced by one that only counts.

const added: number[] = [];
let failEncoding = false;
/** The frame, by its place, that the browser cannot decode. */
let failDecodingAt = -1;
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
    start = jest.fn(async () => {});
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
/** What the route answers for a time: a status, or a throw for a cut connection. */
let answer: (_at: number) => number | 'cut' = () => 200;

const drawImage = jest.fn();

beforeEach(() => {
  added.length = 0;
  failEncoding = false;
  failDecodingAt = -1;
  outputs.length = 0;
  failCancel = false;
  onAdd = () => {};
  asked = [];
  videos = [];
  open = 0;
  mostOpen = 0;
  answer = () => 200;
  drawImage.mockClear();
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    expect(url.startsWith(`${PATH}?t=`)).toBe(true);
    const query = new URLSearchParams(url.split('?')[1]);
    expect([...query.keys()]).toEqual(['t', 'video']);
    const at = Number(query.get('t'));
    asked.push(at);
    videos.push(query.get('video'));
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
      headers: new Headers({ 'X-Wrapped-Entrance-Ms': '1000' }),
      blob: async () => new Blob([`frame ${at}`]),
    } as Response;
  }) as typeof fetch;
  Object.assign(global, {
    createImageBitmap: jest.fn(async () => {
      const place = jest.mocked(createImageBitmap).mock.calls.length - 1;
      if (place === failDecodingAt) throw new Error('not a picture');
      return { width: 1080, height: 1920, close: jest.fn() };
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
  it('asks for the first frame alone, then for the rest two at a time at most', async () => {
    await recordWrappedVideo(PATH);
    expect(asked[0]).toBe(0);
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

  it('writes every frame in order at 30 a second, then the last one still for two seconds', async () => {
    const blob = await recordWrappedVideo(PATH);
    expect(blob.type).toBe('video/mp4');
    const frames = frameTimes(1000).length;
    const hold = (HOLD_MS * VIDEO_FPS) / 1000;
    expect(hold).toBe(60);
    expect(added).toHaveLength(frames + hold);
    added.forEach((timestamp, index) => expect(timestamp).toBeCloseTo(index / 30));
    // The still ones are the canvas as the last frame left it: nothing is drawn for them.
    expect(drawImage).toHaveBeenCalledTimes(frames);
  });

  it('says how far it is: it never goes back and is whole only at the end', async () => {
    const seen: number[] = [];
    await recordWrappedVideo(PATH, (fraction) => seen.push(fraction));
    expect(seen.length).toBeGreaterThan(frameTimes(1000).length);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen.at(-1)).toBe(1);
    expect(seen.filter((fraction) => fraction >= 1)).toHaveLength(1);
    // With every frame here it is nine tenths of the way: the rest is the video itself.
    expect(seen).toContainEqual(expect.closeTo(0.9, 5));
  });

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
    ['a frame answers that the server is busy', (at: number) => (at === 100 ? 503 : 200)],
    ['the connection is cut', (at: number) => (at === 100 ? ('cut' as const) : 200)],
    ['the connection is cut on the first frame', () => 'cut' as const],
  ])('fails in a way that trying again may fix when %s', async (_name, respond) => {
    answer = respond;
    const error = await failure();
    expect(error).toBeInstanceOf(WrappedVideoError);
    expect(error.retryable).toBe(true);
    expect(added).toHaveLength(0);
  });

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

  it('fails for good when the browser cannot encode once it has started', async () => {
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

  it('lets the encoder go when it fails halfway: the file is cancelled, not closed', async () => {
    failEncoding = true;
    const error = await failure();
    expect(error.message).toContain('encoder closed');
    expect(outputs).toHaveLength(1);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('lets the encoder go when a later frame cannot be decoded', async () => {
    failDecodingAt = 3;
    const error = await failure();
    expect(error.retryable).toBe(false);
    expect(error.message).toContain('not a picture');
    expect(added).toHaveLength(3);
    expect(outputs[0].cancel).toHaveBeenCalledTimes(1);
    expect(outputs[0].finalize).not.toHaveBeenCalled();
  });

  it('lets the encoder go when the video is dropped while it is being put together', async () => {
    const control = new AbortController();
    onAdd = () => added.length === 5 && control.abort();
    await expect(recordWrappedVideo(PATH, undefined, control.signal)).rejects.toBeInstanceOf(
      WrappedVideoError,
    );
    expect(added).toHaveLength(5);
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

  it('has no file to cancel when the first frame cannot be decoded', async () => {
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
