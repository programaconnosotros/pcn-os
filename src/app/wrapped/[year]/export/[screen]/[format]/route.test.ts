/**
 * @jest-environment node
 */
import { getAdminUser } from '@/lib/admin';
import { renderWrappedExport } from '@/lib/wrapped/export-image';
import { loadExportPicture } from '@/lib/wrapped/export-picture';
import { loadWrappedScreens } from '@/lib/wrapped/load-screens';
import { GET } from './route';

jest.mock('@/lib/admin', () => ({ getAdminUser: jest.fn() }));
jest.mock('@/lib/wrapped/load-screens', () => ({ loadWrappedScreens: jest.fn() }));
jest.mock('@/lib/wrapped/export-picture', () => ({ loadExportPicture: jest.fn() }));
jest.mock('@/lib/wrapped/export-image', () => ({ renderWrappedExport: jest.fn() }));

const base = { command: null, title: null, note: null };
const screens = [
  { ...base, kind: 'portada', title: '// wrapped 2026' },
  { ...base, kind: 'convocante', photoUrl: 'https://cdn.test/cover.webp', flyerUrl: null },
  { ...base, kind: 'opiniones', note: '> datos hasta el 2 de octubre' },
  { ...base, kind: 'cierre', name: 'programaConNosotros', site: 'programaconnosotros.com' },
];

const get = (year: string, screen: string, format: string) =>
  GET(new Request('http://localhost/'), { params: Promise.resolve({ year, screen, format }) });

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-03T15:00:00Z'));
  jest.mocked(getAdminUser).mockResolvedValue({ id: 'admin', role: 'ADMIN' } as never);
  jest.mocked(loadWrappedScreens).mockResolvedValue(screens as never);
  jest.mocked(loadExportPicture).mockImplementation(async (src) => (src ? `data:${src}` : null));
  jest
    .mocked(renderWrappedExport)
    .mockResolvedValue({ png: Buffer.from('png'), fit: { zoom: 2, level: 0, fits: true } });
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
});
