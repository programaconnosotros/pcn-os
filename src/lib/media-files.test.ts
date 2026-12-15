import sharp from 'sharp';
import { S3CheckError, headObject, publicFileUrl, storageLocation } from '@/lib/s3';
import {
  cleanMedia,
  detectMediaType,
  imageSize,
  mediaRefKey,
  newMediaKey,
  resolveMediaRef,
  resolveMediaRefs,
} from './media-files';

jest.mock('@/lib/s3', () => ({
  ...jest.requireActual('@/lib/s3'),
  headObject: jest.fn(),
}));

const head = jest.mocked(headObject);

const image = (format: 'jpeg' | 'png' | 'webp' | 'gif') =>
  sharp({ create: { width: 6, height: 4, channels: 3, background: '#04f4be' } })
    [format]()
    .toBuffer();

describe('detectMediaType', () => {
  it('recognizes each kept format by its bytes', async () => {
    expect(detectMediaType(await image('jpeg'))).toBe('image/jpeg');
    expect(detectMediaType(await image('png'))).toBe('image/png');
    expect(detectMediaType(await image('webp'))).toBe('image/webp');
    expect(detectMediaType(await image('gif'))).toBe('image/gif');
    expect(detectMediaType(Buffer.from('%PDF-1.7\n%âãÏÓ'))).toBe('application/pdf');
  });

  it('refuses anything else, whatever it claims to be', () => {
    expect(detectMediaType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectMediaType(Buffer.from('<!DOCTYPE html><html>'))).toBeNull();
    expect(detectMediaType(Buffer.from('RIFF0000WAVEfmt '))).toBeNull();
    expect(detectMediaType(Buffer.alloc(0))).toBeNull();
  });
});

describe('newMediaKey', () => {
  it('names a fresh key under media/ by month, with the extension of the type', () => {
    const date = new Date('2026-12-14T12:00:00Z');
    expect(newMediaKey('image/png', date)).toMatch(/^media\/2026-12\/[0-9a-f-]{36}\.png$/);
    expect(newMediaKey('application/pdf', date)).toMatch(/\.pdf$/);
    expect(newMediaKey('image/jpeg', date)).not.toBe(newMediaKey('image/jpeg', date));
  });
});

describe('cleanMedia', () => {
  it('drops the metadata of a photo and keeps its format and size', async () => {
    const withExif = await sharp(await image('jpeg'))
      .withMetadata({ exif: { IFD0: { Copyright: 'GPS secreto' } } })
      .jpeg()
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const clean = await cleanMedia(withExif, 'image/jpeg');
    const metadata = await sharp(clean).metadata();
    expect(metadata.exif).toBeUndefined();
    expect([metadata.format, metadata.width, metadata.height]).toEqual(['jpeg', 6, 4]);
  });

  it('leaves GIFs and PDFs as they came', async () => {
    const gif = await image('gif');
    expect(await cleanMedia(gif, 'image/gif')).toBe(gif);
    const pdf = Buffer.from('%PDF-1.7');
    expect(await cleanMedia(pdf, 'application/pdf')).toBe(pdf);
  });
});

describe('imageSize', () => {
  it('measures images and not PDFs', async () => {
    expect(await imageSize(await image('png'), 'image/png')).toEqual({ width: 6, height: 4 });
    expect(await imageSize(Buffer.from('%PDF-1.7'), 'application/pdf')).toEqual({
      width: null,
      height: null,
    });
    expect(await imageSize(Buffer.from('nope'), 'image/png')).toEqual({
      width: null,
      height: null,
    });
  });
});

describe('mediaRefKey', () => {
  it('takes the id or the public URL of a stored file', () => {
    const key = 'media/2026-12/abc.png';
    expect(mediaRefKey(key)).toBe(key);
    expect(mediaRefKey(publicFileUrl(key))).toBe(key);
    expect(mediaRefKey(`  ${key} `)).toBe(key);
  });

  it('refuses other sites, traversal and odd keys', () => {
    expect(mediaRefKey('https://evil.example/media/x.png')).toBeNull();
    expect(mediaRefKey('media/../secrets.txt')).toBeNull();
    expect(mediaRefKey('/flyers/x.png')).toBeNull();
    expect(mediaRefKey('x.png')).toBeNull();
    expect(mediaRefKey('media/a b.png')).toBeNull();
  });
});

describe('resolveMediaRef', () => {
  beforeEach(() => head.mockReset());

  it('returns the public URL of a stored image after checking it exists', async () => {
    head.mockResolvedValue({ size: 10, contentType: 'image/png' });
    await expect(resolveMediaRef('media/2026-12/a.png', 'image')).resolves.toBe(
      publicFileUrl('media/2026-12/a.png'),
    );
    expect(head).toHaveBeenCalledWith('media/2026-12/a.png');
  });

  it('explains what is wrong with a reference', async () => {
    await expect(resolveMediaRef('https://evil.example/x.png', 'image')).rejects.toThrow(
      /no es un archivo del sitio: subilo primero con upload_file/,
    );
    head.mockResolvedValue(null);
    await expect(resolveMediaRef('media/2026-12/gone.png', 'image')).rejects.toThrow(
      `El archivo media/2026-12/gone.png no existe en el storage del sitio (${storageLocation()})`,
    );
    head.mockResolvedValue({ size: 10, contentType: 'application/pdf' });
    await expect(resolveMediaRef('media/2026-12/doc.pdf', 'image')).rejects.toThrow(
      'no es una imagen',
    );
    head.mockResolvedValue({ size: 10, contentType: 'image/png' });
    await expect(resolveMediaRef('media/2026-12/a.png', 'pdf')).rejects.toThrow('no es un PDF');
  });

  describe('when S3 refuses to look', () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    beforeEach(() =>
      head.mockRejectedValue(new S3CheckError('media/2026-12/a.png', 'AccessDenied', 403)),
    );
    afterAll(() => fetchSpy.mockRestore());

    it('accepts a file the public URL serves', async () => {
      fetchSpy.mockResolvedValue(
        new Response(null, { status: 200, headers: { 'content-type': 'image/png' } }),
      );
      await expect(resolveMediaRef('media/2026-12/a.png', 'image')).resolves.toBe(
        publicFileUrl('media/2026-12/a.png'),
      );
      expect(fetchSpy).toHaveBeenCalledWith(
        publicFileUrl('media/2026-12/a.png'),
        expect.objectContaining({ method: 'HEAD' }),
      );
    });

    it('says what S3 and the public URL answered when neither has it', async () => {
      fetchSpy.mockResolvedValue(new Response(null, { status: 404 }));
      await expect(resolveMediaRef('media/2026-12/a.png', 'image')).rejects.toThrow(
        `No se pudo comprobar media/2026-12/a.png (${storageLocation()}): S3 dio AccessDenied (HTTP 403) y la url pública respondió 404`,
      );
      fetchSpy.mockRejectedValue(new Error('timeout'));
      await expect(resolveMediaRef('media/2026-12/a.png', 'image')).rejects.toThrow(
        'y la url pública no respondió',
      );
    });
  });

  it('keeps paths of the site only when asked to', async () => {
    await expect(
      resolveMediaRef('/flyers/viejo.png', 'image', { allowSitePaths: true }),
    ).resolves.toBe('/flyers/viejo.png');
    await expect(resolveMediaRef('/flyers/viejo.png', 'image')).rejects.toThrow(
      'no es un archivo del sitio',
    );
    await expect(
      resolveMediaRef('//evil.example/x.png', 'image', { allowSitePaths: true }),
    ).rejects.toThrow('no es un archivo del sitio');
    expect(head).not.toHaveBeenCalled();
  });

  it('resolves a list in order', async () => {
    head.mockResolvedValue({ size: 10, contentType: 'image/webp' });
    await expect(resolveMediaRefs(['media/b/2.webp', 'media/b/1.webp'], 'image')).resolves.toEqual([
      publicFileUrl('media/b/2.webp'),
      publicFileUrl('media/b/1.webp'),
    ]);
  });
});
