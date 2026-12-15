import sharp from 'sharp';
import { createPhoto } from '@/actions/gallery/gallery-actions';
import { setEventCoverPhoto } from '@/actions/events/set-event-cover-photo';
import { requireAdmin } from '@/lib/admin';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getObjectBuffer, getPresignedPost, headObject, putImmutableObject } from '@/lib/s3';
import { safeFetch } from '@/lib/safe-fetch';
import {
  addMediaToGallery,
  getMediaUploadForm,
  uploadMediaFromBase64,
  uploadMediaFromUrl,
} from './media';

jest.mock('@/lib/admin', () => ({ requireAdmin: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({ enforceRateLimit: jest.fn() }));
jest.mock('@/lib/safe-fetch', () => ({ safeFetch: jest.fn() }));
jest.mock('@/actions/gallery/gallery-actions', () => ({ createPhoto: jest.fn() }));
jest.mock('@/actions/events/set-event-cover-photo', () => ({ setEventCoverPhoto: jest.fn() }));
jest.mock('@/lib/s3', () => ({
  ...jest.requireActual('@/lib/s3'),
  putImmutableObject: jest.fn(),
  headObject: jest.fn(),
  getObjectBuffer: jest.fn(),
  getPresignedPost: jest.fn(async () => ({ url: 'https://s3.example', fields: { key: 'k' } })),
}));

const png = () =>
  sharp({ create: { width: 8, height: 5, channels: 3, background: '#000' } })
    .png()
    .toBuffer();

const fetched = (body: Buffer | null, status = 200) =>
  ({ ok: status < 300, status, body, headers: new Headers(), url: 'https://x' }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requireAdmin).mockResolvedValue({ id: 'admin-1' } as never);
});

describe('uploadMediaFromUrl', () => {
  it('downloads safely and keeps a copy under media/, typed by its bytes', async () => {
    jest.mocked(safeFetch).mockResolvedValue(fetched(await png()));
    const stored = await uploadMediaFromUrl('https://cdn.example.com/flyer.jpg');

    expect(safeFetch).toHaveBeenCalledWith(
      'https://cdn.example.com/flyer.jpg',
      expect.objectContaining({ maxBytes: 30 * 1024 * 1024 }),
    );
    expect(enforceRateLimit).toHaveBeenCalledWith('upload');
    expect(stored).toMatchObject({
      id: expect.stringMatching(/^media\/\d{4}-\d{2}\/[0-9a-f-]{36}\.png$/),
      contentType: 'image/png',
      kind: 'image',
      width: 8,
      height: 5,
    });
    expect(stored.url).toContain(stored.id);
    expect(putImmutableObject).toHaveBeenCalledWith(stored.id, expect.any(Buffer), 'image/png');
  });

  it('refuses what is not an image or a PDF, failures and oversized files', async () => {
    jest.mocked(safeFetch).mockResolvedValue(fetched(Buffer.from('<html>hola</html>')));
    await expect(uploadMediaFromUrl('https://x.example/a.png')).rejects.toThrow(
      'Solo se pueden subir imágenes (JPG, PNG, WebP, GIF) o PDF',
    );
    jest.mocked(safeFetch).mockResolvedValue(fetched(null, 404));
    await expect(uploadMediaFromUrl('https://x.example/a.png')).rejects.toThrow(
      'La URL respondió 404',
    );
    jest.mocked(safeFetch).mockResolvedValue(fetched(null));
    await expect(uploadMediaFromUrl('https://x.example/a.png')).rejects.toThrow('demasiado grande');
    jest
      .mocked(safeFetch)
      .mockRejectedValue(new Error('169.254.169.254 apunta a una dirección interna'));
    await expect(uploadMediaFromUrl('http://169.254.169.254/latest')).rejects.toThrow(
      'No se pudo descargar el archivo de esa URL',
    );
    const bigPng = Buffer.concat([(await png()).subarray(0, 8), Buffer.alloc(11 * 1024 * 1024)]);
    jest.mocked(safeFetch).mockResolvedValue(fetched(bigPng));
    await expect(uploadMediaFromUrl('https://x.example/a.png')).rejects.toThrow(
      'El archivo pesa más de 10 MB',
    );
    await expect(uploadMediaFromUrl('file:///etc/passwd')).rejects.toThrow();
    expect(putImmutableObject).not.toHaveBeenCalled();
  });

  it('is only for admins', async () => {
    jest.mocked(requireAdmin).mockRejectedValue(new Error('No autorizado'));
    await expect(uploadMediaFromUrl('https://x.example/a.png')).rejects.toThrow('No autorizado');
    expect(safeFetch).not.toHaveBeenCalled();
  });
});

describe('uploadMediaFromBase64', () => {
  it('takes base64 with or without a data: prefix, and PDFs as they are', async () => {
    const base64 = (await png()).toString('base64');
    expect(await uploadMediaFromBase64(`data:image/png;base64,${base64}`)).toMatchObject({
      contentType: 'image/png',
    });
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n');
    const stored = await uploadMediaFromBase64(pdf.toString('base64'));
    expect(stored).toMatchObject({ contentType: 'application/pdf', kind: 'pdf', width: null });
    expect(stored.id).toMatch(/\.pdf$/);
    expect(putImmutableObject).toHaveBeenLastCalledWith(stored.id, pdf, 'application/pdf');
  });

  it('refuses broken base64', async () => {
    await expect(uploadMediaFromBase64('no es base64!!')).rejects.toThrow('El base64 no es válido');
  });
});

describe('getMediaUploadForm', () => {
  it('signs a form for one key, capped by type', async () => {
    const form = await getMediaUploadForm('application/pdf');
    expect(form.id).toMatch(/^media\/.+\.pdf$/);
    expect(getPresignedPost).toHaveBeenCalledWith(form.id, 'application/pdf', 30 * 1024 * 1024);
    expect(form.upload).toEqual({ url: 'https://s3.example', fields: { key: 'k' } });
    await expect(getMediaUploadForm('image/svg+xml')).rejects.toThrow();
  });
});

describe('addMediaToGallery', () => {
  it('hands a copy to createPhoto and sets the event cover when asked', async () => {
    const buffer = await png();
    jest.mocked(headObject).mockResolvedValue({ size: buffer.length, contentType: 'image/png' });
    jest.mocked(getObjectBuffer).mockResolvedValue(buffer);
    jest.mocked(createPhoto).mockResolvedValue({ id: 'photo-1', status: 'APPROVED' } as never);

    const result = await addMediaToGallery('media/2026-12/a.png', {
      takenAt: '2026-12-10T19:00:00-03:00',
      eventId: 'event-1',
      cover: true,
    });

    const [originalKey, details] = jest.mocked(createPhoto).mock.calls[0];
    expect(originalKey).toMatch(/^gallery\/originals\/[0-9a-f-]{36}\.png$/);
    expect(putImmutableObject).toHaveBeenCalledWith(originalKey, buffer, 'image/png');
    expect(details).toMatchObject({ eventId: 'event-1', working: false });
    expect(setEventCoverPhoto).toHaveBeenCalledWith('event-1', 'photo-1');
    expect(result).toEqual({ id: 'photo-1', status: 'APPROVED', cover: true });
  });

  it('needs the event to use it as cover', async () => {
    await expect(
      addMediaToGallery('media/2026-12/a.png', { takenAt: '2026-12-10T19:00:00Z', cover: true }),
    ).rejects.toThrow('Para usarla de portada, pasá el evento');
    expect(createPhoto).not.toHaveBeenCalled();
  });
});
