/**
 * @jest-environment node
 */
import sharp from 'sharp';
import { safeFetch } from '@/lib/safe-fetch';
import { loadExportPicture, toDataUrl } from './export-picture';

jest.mock('@/lib/safe-fetch', () => ({ safeFetch: jest.fn() }));

const webp = (width = 40, height = 30) =>
  sharp({
    create: { width, height, channels: 4, background: { r: 4, g: 244, b: 190, alpha: 0.5 } },
  })
    .webp()
    .toBuffer();

const decode = async (dataUrl: string) => {
  const [head, body] = dataUrl.split(',');
  return { head, meta: await sharp(Buffer.from(body, 'base64')).metadata() };
};

const answer = (body: Buffer | null, ok = true) =>
  jest.mocked(safeFetch).mockResolvedValue({ ok, body, status: ok ? 200 : 404 } as never);

describe('toDataUrl', () => {
  it('turns a WebP into a JPEG satori can read', async () => {
    const { head, meta } = await decode(await toDataUrl(await webp(), 'jpeg'));
    expect(head).toBe('data:image/jpeg;base64');
    expect(meta).toMatchObject({ format: 'jpeg', width: 40, height: 30 });
  });

  it('turns a WebP into a PNG that keeps its transparency', async () => {
    const { head, meta } = await decode(await toDataUrl(await webp(), 'png'));
    expect(head).toBe('data:image/png;base64');
    expect(meta).toMatchObject({ format: 'png', hasAlpha: true });
  });

  it('never makes a picture wider than it is drawn', async () => {
    const { meta } = await decode(await toDataUrl(await webp(3000, 1500), 'jpeg'));
    expect(meta).toMatchObject({ width: 1200, height: 600 });
  });
});

describe('loadExportPicture', () => {
  it('reads the logo of the site, a WebP in public/, as a PNG', async () => {
    const { meta } = await decode((await loadExportPicture('/logo.webp', 'png'))!);
    expect(meta.format).toBe('png');
    expect(safeFetch).not.toHaveBeenCalled();
  });

  it('fetches a remote WebP through safeFetch, with a size cap, and converts it', async () => {
    answer(await webp());
    const { meta } = await decode((await loadExportPicture('https://cdn.test/a.webp', 'jpeg'))!);
    expect(meta.format).toBe('jpeg');
    expect(safeFetch).toHaveBeenCalledWith(
      'https://cdn.test/a.webp',
      expect.objectContaining({ maxBytes: expect.any(Number), timeoutMs: expect.any(Number) }),
    );
  });

  it.each([
    ['there is no picture', null],
    ['the file does not exist', '/no-such-picture.webp'],
    ['the path leaves public/', '/../package.json'],
    ['the path leaves public/ encoded', '/%2e%2e/package.json'],
    ['it is not a path of the site nor a URL', 'logo.webp'],
    ['the file is not a picture', '/sw.js'],
  ])('is null when %s', async (_name, src) => {
    expect(await loadExportPicture(src, 'jpeg')).toBeNull();
  });

  it('is null when the fetch fails, answers an error, or what comes is not a picture', async () => {
    jest.mocked(safeFetch).mockRejectedValue(new Error('blocked'));
    expect(await loadExportPicture('https://cdn.test/a.webp', 'jpeg')).toBeNull();
    answer(await webp(), false);
    expect(await loadExportPicture('https://cdn.test/a.webp', 'jpeg')).toBeNull();
    answer(null);
    expect(await loadExportPicture('https://cdn.test/a.webp', 'jpeg')).toBeNull();
    answer(Buffer.from('not a picture'));
    expect(await loadExportPicture('https://cdn.test/a.webp', 'jpeg')).toBeNull();
  });
});
