/**
 * @jest-environment node
 */
import { getAdminUser } from '@/lib/admin';
import { forgetFrames } from '@/lib/wrapped/export-frames';
import {
  drawWrappedExport,
  prepareWrappedExport,
  renderWrappedExport,
} from '@/lib/wrapped/export-image';
import { loadExportPicture } from '@/lib/wrapped/export-picture';
import { loadWrappedScreens } from '@/lib/wrapped/load-screens';
import { GET } from './route';

jest.mock('@/lib/admin', () => ({ getAdminUser: jest.fn() }));
jest.mock('@/lib/wrapped/load-screens', () => ({ loadWrappedScreens: jest.fn() }));
jest.mock('@/lib/wrapped/export-picture', () => ({ loadExportPicture: jest.fn() }));
jest.mock('@/lib/wrapped/export-image', () => ({
  renderWrappedExport: jest.fn(),
  prepareWrappedExport: jest.fn(),
  drawWrappedExport: jest.fn(),
}));

const base = { command: null, title: null, note: null };
const screens = [
  { ...base, kind: 'portada', title: '// wrapped 2026' },
  { ...base, kind: 'convocante', photoUrl: 'https://cdn.test/cover.webp', flyerUrl: null },
  { ...base, kind: 'opiniones', note: '> datos hasta el 2 de octubre' },
  { ...base, kind: 'cierre', name: 'programaConNosotros', site: 'programaconnosotros.com' },
];

const get = (year: string, screen: string, format: string, query = '') =>
  GET(new Request(`http://localhost/${query}`), {
    params: Promise.resolve({ year, screen, format }),
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-03T15:00:00Z'));
  jest.mocked(getAdminUser).mockResolvedValue({ id: 'admin', role: 'ADMIN' } as never);
  jest.mocked(loadWrappedScreens).mockResolvedValue(screens as never);
  jest.mocked(loadExportPicture).mockImplementation(async (src) => (src ? `data:${src}` : null));
  jest
    .mocked(renderWrappedExport)
    .mockResolvedValue({ png: Buffer.from('png'), fit: { zoom: 2, level: 0, fits: true } });
  forgetFrames();
  jest.mocked(prepareWrappedExport).mockImplementation(
    async (input) =>
      ({
        ...input,
        fit: { zoom: 1.9, level: 1, fits: true },
        top: 0,
        steps: [],
        entranceMs: 1500,
      }) as never,
  );
  jest
    .mocked(drawWrappedExport)
    .mockImplementation(async (_prepared, at) => Buffer.from(`frame ${at}`));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('/wrapped/[year]/export/[screen]/[format]', () => {
  it('is not found without a session or for a user who is not an admin, before reading anything', async () => {
    jest.mocked(getAdminUser).mockResolvedValue(null);
    const response = await get('2026', '1', 'post');
    expect(response.status).toBe(404);
    expect(loadWrappedScreens).not.toHaveBeenCalled();
    expect(renderWrappedExport).not.toHaveBeenCalled();
  });

  it.each([
    ['a year that is not a year', 'abcd', '1', 'post'],
    ['a year before the first wrapped', '2025', '1', 'post'],
    ['a year that has not come', '2027', '1', 'post'],
    ['a screen that is not a number', '2026', 'opiniones', 'post'],
    ['a screen with a sign', '2026', '-1', 'post'],
    ['a format that does not exist', '2026', '1', 'banner'],
    ['a format in other case', '2026', '1', 'POST'],
  ])('is not found for %s, without reading anything', async (_name, year, screen, format) => {
    expect((await get(year, screen, format)).status).toBe(404);
    expect(loadWrappedScreens).not.toHaveBeenCalled();
  });

  it.each(['0', '5', '99'])(
    'is not found for the screen %s, which the year does not have',
    async (screen) => {
      expect((await get('2026', screen, 'post')).status).toBe(404);
      expect(renderWrappedExport).not.toHaveBeenCalled();
    },
  );

  it('answers the image of the screen as a PNG to download, named after it', async () => {
    const response = await get('2026', '3', 'story');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="wrapped-2026-03-opiniones-story.png"',
    );
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('X-Wrapped-Fit')).toBe('zoom=2; lost=0; whole');
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('png');
  });

  it('draws it from the screens of the page: the same name, heading, address and note', async () => {
    await get('2026', '3', 'story');
    expect(loadWrappedScreens).toHaveBeenCalledWith(2026);
    expect(renderWrappedExport).toHaveBeenCalledWith({
      screen: screens[2],
      format: 'story',
      pictures: { logo: 'data:/logo.webp', picture: null },
      name: 'programaConNosotros',
      brand: '// wrapped 2026',
      address: 'programaconnosotros.com/wrapped/2026',
      note: '> datos hasta el 2 de octubre',
    });
  });

  const pictureOf = () => jest.mocked(renderWrappedExport).mock.calls[0][0].pictures;

  it('does not load the logo for a post, whose image has no header to show it in', async () => {
    await get('2026', '3', 'post');
    expect(loadExportPicture).not.toHaveBeenCalledWith('/logo.webp', expect.anything());
    expect(renderWrappedExport).toHaveBeenCalledWith({
      screen: screens[2],
      format: 'post',
      pictures: { logo: null, picture: null },
      name: 'programaConNosotros',
      brand: '// wrapped 2026',
      address: 'programaconnosotros.com/wrapped/2026',
      note: '> datos hasta el 2 de octubre',
    });
  });

  it('puts the cover photo of the biggest event in its image', async () => {
    await get('2026', '2', 'post');
    expect(pictureOf().picture).toEqual({ src: 'data:https://cdn.test/cover.webp', kind: 'photo' });
  });

  it('uses the flyer when there is no photo, or the photo cannot be had', async () => {
    jest
      .mocked(loadWrappedScreens)
      .mockResolvedValue([
        screens[0],
        { ...screens[1], photoUrl: 'https://cdn.test/broken.webp', flyerUrl: '/events/flyer.webp' },
      ] as never);
    jest
      .mocked(loadExportPicture)
      .mockImplementation(async (src) => (src && !src.includes('broken') ? `data:${src}` : null));
    await get('2026', '2', 'post');
    expect(pictureOf().picture).toEqual({ src: 'data:/events/flyer.webp', kind: 'flyer' });
  });

  it('still answers the image when no picture can be had, not even the logo', async () => {
    jest.mocked(loadExportPicture).mockResolvedValue(null);
    const response = await get('2026', '2', 'story');
    expect(response.status).toBe(200);
    expect(pictureOf()).toEqual({ logo: null, picture: null });
  });

  describe('with ?t=, a frame of the video of the screen', () => {
    const VIDEO = '3f2b8c1e-5d47-4a6b-9c0d-1e2f3a4b5c6d';
    const OTHER = '9a8b7c6d-5e4f-4321-8fed-cba987654321';
    /** The frame `time` milliseconds into the video `video` of a screen. */
    const frame = (screen: string, format: string, time: number | string, video = VIDEO) =>
      get('2026', screen, format, `?t=${time}&video=${video}`);

    it('is not found without an admin, before reading anything', async () => {
      jest.mocked(getAdminUser).mockResolvedValue(null);
      expect((await frame('3', 'story', 0)).status).toBe(404);
      expect(loadWrappedScreens).not.toHaveBeenCalled();
      expect(prepareWrappedExport).not.toHaveBeenCalled();
    });

    it.each(['', 'abc', '-1', '1.5', '1e3', ' 100', '60001', '100000', '0x10'])(
      'is not found for the time "%s", without reading anything',
      async (time) => {
        expect((await frame('3', 'story', encodeURIComponent(time))).status).toBe(404);
        expect(loadWrappedScreens).not.toHaveBeenCalled();
        expect(drawWrappedExport).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['none', '?t=0'],
      ['an empty one', '?t=0&video='],
      ['a word', '?t=0&video=mine'],
      ['a number', '?t=0&video=1'],
      ['an id with something after it', `?t=0&video=${VIDEO}/..`],
      ['none, later in the video', '?t=33'],
    ])('is not found for a frame that says which video it is of with %s', async (_name, query) => {
      expect((await get('2026', '3', 'story', query)).status).toBe(404);
      expect(loadWrappedScreens).not.toHaveBeenCalled();
      expect(prepareWrappedExport).not.toHaveBeenCalled();
      expect(drawWrappedExport).not.toHaveBeenCalled();
    });

    it('is not found for a screen the year does not have', async () => {
      expect((await frame('9', 'story', 0)).status).toBe(404);
      expect(drawWrappedExport).not.toHaveBeenCalled();
    });

    it('answers the screen that many milliseconds into its entrance, and how long the entrance is', async () => {
      await frame('3', 'story', 0);
      const response = await frame('3', 'story', 400);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('image/png');
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      expect(response.headers.get('X-Wrapped-Entrance-Ms')).toBe('1500');
      expect(response.headers.get('X-Wrapped-Fit')).toBe('zoom=1.9; lost=1; whole');
      expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('frame 400');
      expect(prepareWrappedExport).toHaveBeenCalledWith({
        screen: screens[2],
        format: 'story',
        pictures: { logo: 'data:/logo.webp', picture: null },
        name: 'programaConNosotros',
        brand: '// wrapped 2026',
        address: 'programaconnosotros.com/wrapped/2026',
        note: '> datos hasta el 2 de octubre',
      });
      expect(drawWrappedExport).toHaveBeenCalledWith(
        expect.objectContaining({ screen: screens[2], entranceMs: 1500 }),
        400,
      );
      expect(renderWrappedExport).not.toHaveBeenCalled();
    });

    it('says how long the entrance is in the first frame, the one that prepares the video', async () => {
      const response = await frame('3', 'story', 0);
      expect(response.status).toBe(200);
      expect(response.headers.get('X-Wrapped-Entrance-Ms')).toBe('1500');
      expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('frame 0');
    });

    it('takes the longest time there is, and has none of the headers of a frame without a time', async () => {
      await frame('3', 'story', 0);
      expect((await frame('3', 'story', 60000)).status).toBe(200);
      const image = await get('2026', '3', 'story');
      expect(image.headers.get('X-Wrapped-Entrance-Ms')).toBeNull();
    });

    it('loads the screens and the pictures and fits the screen once for all the frames of a video', async () => {
      for (const time of [0, 33, 67, 100, 1500]) {
        expect((await frame('2', 'post', time)).status).toBe(200);
      }
      expect(loadWrappedScreens).toHaveBeenCalledTimes(1);
      expect(loadExportPicture).toHaveBeenCalledTimes(1);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(1);
      expect(drawWrappedExport).toHaveBeenCalledTimes(5);
    });

    it('shares that work between the frames asked for at once', async () => {
      await frame('3', 'post', 0);
      const responses = await Promise.all(
        [33, 67, 100, 133].map((time) => frame('3', 'post', time)),
      );
      expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(1);
    });

    it('works it out again for the first frame, so each video is made from the data of its moment', async () => {
      await frame('3', 'post', 0);
      await frame('3', 'post', 33);
      await frame('3', 'post', 0);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(2);
    });

    it('keeps the work of each screen and format apart', async () => {
      await frame('3', 'post', 0);
      await frame('3', 'story', 0);
      await frame('2', 'post', 0);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(3);
      // A video is of one screen in one format: its id is of no use for another.
      expect((await frame('1', 'post', 33)).status).toBe(503);
    });

    it('prepares two videos of the same screen and format made at once apart, each drawn from its own', async () => {
      const fit = { zoom: 2, level: 0, fits: true };
      // The second video is prepared otherwise, shorter: nothing of it reaches the first.
      jest
        .mocked(prepareWrappedExport)
        .mockImplementationOnce(
          async (input) => ({ ...input, fit, entranceMs: 1500, of: 'a' }) as never,
        )
        .mockImplementationOnce(
          async (input) => ({ ...input, fit, entranceMs: 900, of: 'b' }) as never,
        );
      const firstOfA = await frame('3', 'post', 0, VIDEO);
      const firstOfB = await frame('3', 'post', 0, OTHER);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(2);
      expect(firstOfA.headers.get('X-Wrapped-Entrance-Ms')).toBe('1500');
      expect(firstOfB.headers.get('X-Wrapped-Entrance-Ms')).toBe('900');

      const laterOfA = await frame('3', 'post', 1500, VIDEO);
      const laterOfB = await frame('3', 'post', 900, OTHER);
      expect(laterOfA.headers.get('X-Wrapped-Entrance-Ms')).toBe('1500');
      expect(laterOfB.headers.get('X-Wrapped-Entrance-Ms')).toBe('900');
      expect(drawWrappedExport).toHaveBeenCalledWith(expect.objectContaining({ of: 'a' }), 1500);
      expect(drawWrappedExport).toHaveBeenCalledWith(expect.objectContaining({ of: 'b' }), 900);
      expect(drawWrappedExport).not.toHaveBeenCalledWith(
        expect.objectContaining({ of: 'b' }),
        1500,
      );
      expect(prepareWrappedExport).toHaveBeenCalledTimes(2);
    });

    it('answers a frame whose video was never prepared with an error to start again after, building nothing', async () => {
      const response = await frame('3', 'post', 33);
      expect(response.status).toBe(503);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      expect(response.headers.get('X-Wrapped-Entrance-Ms')).toBeNull();
      expect(loadWrappedScreens).not.toHaveBeenCalled();
      expect(prepareWrappedExport).not.toHaveBeenCalled();
      expect(drawWrappedExport).not.toHaveBeenCalled();
    });

    it('answers the same once what was prepared for the video is too old', async () => {
      await frame('3', 'post', 0);
      jest.advanceTimersByTime(5 * 60_000 - 1);
      expect((await frame('3', 'post', 33)).status).toBe(200);
      jest.advanceTimersByTime(1);
      expect((await frame('3', 'post', 67)).status).toBe(503);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(1);
    });

    it('answers the same once newer videos have pushed what was prepared for it out', async () => {
      await frame('3', 'post', 0);
      const newer = [1, 2, 3, 4].map((digit) => OTHER.replace(/^9/, String(digit)));
      for (const video of newer) await frame('3', 'post', 0, video);
      expect((await frame('3', 'post', 33)).status).toBe(503);
      expect((await frame('3', 'post', 33, newer[3])).status).toBe(200);
      expect(prepareWrappedExport).toHaveBeenCalledTimes(5);
    });

    it('checks the session for every frame, whatever is kept', async () => {
      await frame('3', 'post', 0);
      jest.mocked(getAdminUser).mockResolvedValue(null);
      expect((await frame('3', 'post', 33)).status).toBe(404);
    });

    it('draws two frames at once at most, whatever screens they are of, and the rest in turn', async () => {
      // On the real clock from the start: what is kept for the videos is as old as it says.
      jest.useRealTimers();
      await frame('3', 'post', 0);
      await frame('2', 'story', 0, OTHER);
      let running = 0;
      let most = 0;
      jest.mocked(drawWrappedExport).mockImplementation(async (_prepared, at) => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setImmediate(resolve));
        running--;
        return Buffer.from(`frame ${at}`);
      });
      const responses = await Promise.all([
        ...[33, 67, 100, 133].map((time) => frame('3', 'post', time)),
        ...[33, 67, 100].map((time) => frame('2', 'story', time, OTHER)),
      ]);
      expect(responses.map(({ status }) => status)).toEqual(Array(7).fill(200));
      expect(most).toBe(2);
    });

    it('does not make the image wait for the frames being drawn', async () => {
      jest.useRealTimers();
      await frame('3', 'post', 0);
      const pending: (() => void)[] = [];
      jest
        .mocked(drawWrappedExport)
        .mockImplementation(
          () => new Promise((resolve) => pending.push(() => resolve(Buffer.from('frame')))),
        );
      const frames = [33, 67, 100].map((time) => frame('3', 'post', time));
      while (pending.length < 2) await new Promise((resolve) => setImmediate(resolve));
      // Two frames hold the turns and a third waits; the image is answered all the same.
      expect((await get('2026', '3', 'post')).status).toBe(200);
      expect(pending).toHaveLength(2);
      const done = Promise.all(frames);
      // Each frame that ends lets the next one in.
      for (let ended = 0; ended < 3; ended++) {
        while (pending.length === 0) await new Promise((resolve) => setImmediate(resolve));
        pending.shift()!();
      }
      expect((await done).map(({ status }) => status)).toEqual([200, 200, 200]);
    });

    it('leaves the image as it was: without a time nothing is kept', async () => {
      await get('2026', '3', 'post');
      await get('2026', '3', 'post');
      expect(renderWrappedExport).toHaveBeenCalledTimes(2);
      expect(prepareWrappedExport).not.toHaveBeenCalled();
    });
  });
});
