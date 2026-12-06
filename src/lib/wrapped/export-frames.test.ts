import { forgetFrames, inDrawingTurn, keptForFrames } from './export-frames';

beforeEach(() => {
  jest.useFakeTimers();
  forgetFrames();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('keptForFrames', () => {
  it('builds once for a key and gives the same to whoever asks next', async () => {
    const build = jest.fn(async () => ({ fit: 2 }));
    const first = await keptForFrames('2026/5/story', false, build);
    expect(await keptForFrames('2026/5/story', false, build)).toBe(first);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('shares one build between those who ask while it is on its way', async () => {
    const build = jest.fn(async () => ({}));
    await Promise.all([
      keptForFrames('key', false, build),
      keptForFrames('key', false, build),
      keptForFrames('key', false, build),
    ]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('builds again when asked for it fresh, and keeps the new one', async () => {
    const build = jest.fn(async () => ({}));
    const old = await keptForFrames('key', false, build);
    const fresh = await keptForFrames('key', true, build);
    expect(fresh).not.toBe(old);
    expect(await keptForFrames('key', false, build)).toBe(fresh);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('keeps each key apart', async () => {
    const build = jest.fn(async () => ({}));
    await keptForFrames('2026/5/story', false, build);
    await keptForFrames('2026/5/post', false, build);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('forgets what it keeps after five minutes', async () => {
    const build = jest.fn(async () => ({}));
    await keptForFrames('key', false, build);
    jest.advanceTimersByTime(5 * 60_000 - 1);
    await keptForFrames('key', false, build);
    expect(build).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await keptForFrames('key', false, build);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('keeps the work of four videos at most, dropping the oldest', async () => {
    const build = jest.fn(async () => ({}));
    for (const key of ['a', 'b', 'c', 'd', 'e']) await keptForFrames(key, false, build);
    expect(build).toHaveBeenCalledTimes(5);
    await keptForFrames('e', false, build);
    await keptForFrames('b', false, build);
    expect(build).toHaveBeenCalledTimes(5);
    await keptForFrames('a', false, build);
    expect(build).toHaveBeenCalledTimes(6);
  });

  it('does not keep a build that gives nothing or fails', async () => {
    const nothing = jest.fn(async () => null);
    expect(await keptForFrames('key', false, nothing)).toBeNull();
    expect(await keptForFrames('key', false, nothing)).toBeNull();
    expect(nothing).toHaveBeenCalledTimes(2);

    const failing = jest.fn(async () => {
      throw new Error('sin base');
    });
    await expect(keptForFrames('other', false, failing)).rejects.toThrow('sin base');
    await expect(keptForFrames('other', false, failing)).rejects.toThrow('sin base');
    expect(failing).toHaveBeenCalledTimes(2);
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
