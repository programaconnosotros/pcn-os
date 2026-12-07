import { forgetFrames, inDrawingTurn, keepForFrames, keptForFrames } from './export-frames';

beforeEach(() => {
  jest.useFakeTimers();
  forgetFrames();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('what is kept for the frames of a video', () => {
  it('builds for the first frame and gives the same to the frames that come next', async () => {
    const build = jest.fn(async () => ({ fit: 2 }));
    const first = await keepForFrames('2026/5/story/a', build);
    expect(await keptForFrames('2026/5/story/a')).toBe(first);
    expect(await keptForFrames('2026/5/story/a')).toBe(first);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('gives the frames that ask while it is being built the build on its way', async () => {
    let done = (_value: object) => {};
    const build = jest.fn(() => new Promise<object>((resolve) => (done = resolve)));
    const first = keepForFrames('key', build);
    const later = [keptForFrames('key'), keptForFrames('key')];
    done({ fit: 2 });
    expect(await Promise.all(later)).toEqual([await first, await first]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('has nothing for a video that was never prepared, and builds nothing for it', () => {
    expect(keptForFrames('key')).toBeUndefined();
  });

  it('builds again when the first frame is asked for again, and keeps the new one', async () => {
    const build = jest.fn(async () => ({}));
    const old = await keepForFrames('key', build);
    const fresh = await keepForFrames('key', build);
    expect(fresh).not.toBe(old);
    expect(await keptForFrames('key')).toBe(fresh);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('keeps each video apart, even two of the same screen and format', async () => {
    const one = await keepForFrames('2026/5/story/a', async () => ({ of: 'a' }));
    const other = await keepForFrames('2026/5/story/b', async () => ({ of: 'b' }));
    expect(await keptForFrames('2026/5/story/a')).toBe(one);
    expect(await keptForFrames('2026/5/story/b')).toBe(other);
    expect(keptForFrames('2026/5/post/a')).toBeUndefined();
  });

  it('forgets what it keeps after five minutes, and does not build it again', async () => {
    const build = jest.fn(async () => ({}));
    await keepForFrames('key', build);
    jest.advanceTimersByTime(5 * 60_000 - 1);
    expect(keptForFrames('key')).toBeDefined();
    jest.advanceTimersByTime(1);
    expect(keptForFrames('key')).toBeUndefined();
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('keeps the work of four videos at most, dropping the oldest', async () => {
    const build = jest.fn(async () => ({}));
    for (const key of ['a', 'b', 'c', 'd', 'e']) await keepForFrames(key, build);
    expect(keptForFrames('a')).toBeUndefined();
    for (const key of ['b', 'c', 'd', 'e']) expect(keptForFrames(key)).toBeDefined();
    expect(build).toHaveBeenCalledTimes(5);
  });

  it('does not keep a build that gives nothing or fails', async () => {
    expect(await keepForFrames('key', async () => null)).toBeNull();
    expect(keptForFrames('key')).toBeUndefined();

    const failing = async () => {
      throw new Error('sin base');
    };
    await expect(keepForFrames('other', failing)).rejects.toThrow('sin base');
    expect(keptForFrames('other')).toBeUndefined();
  });
});

describe('inDrawingTurn', () => {
  /** A drawing the test ends when it wants, and the record of which have started. */
  const drawings = () => {
    const started: string[] = [];
    const ends = new Map<string, { resolve: () => void; reject: (_error: Error) => void }>();
    const draw = (name: string) =>
      inDrawingTurn(
        () =>
          new Promise<string>((resolve, reject) => {
            started.push(name);
            ends.set(name, { resolve: () => resolve(name), reject });
          }),
      );
    return { started, ends, draw };
  };
  /** Lets everything that can go on do so. */
  const settle = async () => {
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
  };

  it('gives back what the drawing gives', async () => {
    expect(await inDrawingTurn(async () => 'png')).toBe('png');
  });

  it('never runs more than two at once', async () => {
    let running = 0;
    let most = 0;
    const draw = () =>
      inDrawingTurn(async () => {
        most = Math.max(most, ++running);
        await settle();
        running--;
      });
    await Promise.all(Array.from({ length: 9 }, draw));
    expect(most).toBe(2);
    expect(running).toBe(0);
  });

  it('makes the rest wait and starts them in the order they came', async () => {
    const { started, ends, draw } = drawings();
    const all = ['a', 'b', 'c', 'd', 'e'].map(draw);
    await settle();
    expect(started).toEqual(['a', 'b']);
    // The second ends first: its turn goes to the one that has waited longest.
    ends.get('b')!.resolve();
    await settle();
    expect(started).toEqual(['a', 'b', 'c']);
    ends.get('a')!.resolve();
    await settle();
    expect(started).toEqual(['a', 'b', 'c', 'd']);
    ends.get('c')!.resolve();
    ends.get('d')!.resolve();
    await settle();
    expect(started).toEqual(['a', 'b', 'c', 'd', 'e']);
    ends.get('e')!.resolve();
    expect(await Promise.all(all)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('gives the turn up when a drawing fails, and passes the failure on', async () => {
    const { started, ends, draw } = drawings();
    const failing = draw('a');
    const other = draw('b');
    const waiting = draw('c');
    await settle();
    expect(started).toEqual(['a', 'b']);
    ends.get('a')!.reject(new Error('sin memoria'));
    await expect(failing).rejects.toThrow('sin memoria');
    await settle();
    expect(started).toEqual(['a', 'b', 'c']);
    ends.get('b')!.resolve();
    ends.get('c')!.resolve();
    await Promise.all([other, waiting]);

    // Both turns are free again: two more start at once.
    const next = drawings();
    const more = ['x', 'y', 'z'].map(next.draw);
    await settle();
    expect(next.started).toEqual(['x', 'y']);
    for (const name of ['x', 'y']) next.ends.get(name)!.resolve();
    await settle();
    next.ends.get('z')!.resolve();
    await Promise.all(more);
  });

  it('gives the turn up when a drawing throws before it starts', async () => {
    await expect(
      inDrawingTurn(() => {
        throw new Error('roto');
      }),
    ).rejects.toThrow('roto');
    const { started, draw, ends } = drawings();
    const both = ['a', 'b'].map(draw);
    await settle();
    expect(started).toEqual(['a', 'b']);
    for (const name of ['a', 'b']) ends.get(name)!.resolve();
    await Promise.all(both);
  });
});
