import sharp from 'sharp';
import {
  MAX_IMAGE_BYTES,
  S3CheckError,
  headObject,
  keyFromPublicUrl,
  publicFileUrl,
  storageLocation,
} from '@/lib/s3';

// Files an admin (or Claude, through the MCP server) uploads to use somewhere else on the site: an
// event flyer, a gallery photo, the pieces of a social media post. Each one gets its own key under
// MEDIA_FOLDER; that key is the file's id, and its public URL works wherever the site takes one.

export const MEDIA_FOLDER = 'media';

/** A LinkedIn document carousel can be long; images keep the site's usual cap. */
export const MAX_PDF_BYTES = 30 * 1024 * 1024;

export const MEDIA_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
} as const;

export type MediaType = keyof typeof MEDIA_TYPES;
export type MediaKind = 'image' | 'pdf';

export const mediaKindOf = (type: string): MediaKind | null =>
  type === 'application/pdf' ? 'pdf' : type in MEDIA_TYPES ? 'image' : null;

export const maxBytesFor = (type: MediaType) =>
  type === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;

const startsWith = (buffer: Buffer, bytes: number[], offset = 0) =>
  buffer.length >= offset + bytes.length && bytes.every((byte, i) => buffer[offset + i] === byte);

/**
 * What a file really is, from its first bytes: never from the name or the Content-Type someone
 * sent, which can say anything. Null for anything the site doesn't keep.
 */
export const detectMediaType = (buffer: Buffer): MediaType | null => {
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buffer, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
  if (
    startsWith(buffer, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(buffer, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return 'image/webp';
  if (startsWith(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
};

/** `media/<yyyy-mm>/<uuid>.<ext>`: a fresh key for every file, so the object never changes. */
export const newMediaKey = (type: MediaType, now = new Date()) =>
  `${MEDIA_FOLDER}/${now.toISOString().slice(0, 7)}/${crypto.randomUUID()}.${MEDIA_TYPES[type]}`;

/**
 * Applies the photo's rotation and drops its metadata (GPS included) without changing its format
 * or size. GIFs and PDFs stay as they came: re-encoding would lose the animation or the document.
 */
export async function cleanMedia(buffer: Buffer, type: MediaType): Promise<Buffer> {
  if (type === 'image/jpeg')
    return sharp(buffer, { failOn: 'none' }).rotate().jpeg({ quality: 92 }).toBuffer();
  if (type === 'image/png') return sharp(buffer, { failOn: 'none' }).rotate().png().toBuffer();
  if (type === 'image/webp')
    return sharp(buffer, { failOn: 'none' }).rotate().webp({ quality: 92 }).toBuffer();
  return buffer;
}

/** Width and height of an image, or nulls for a PDF or anything sharp can't read. */
export async function imageSize(buffer: Buffer, type: MediaType) {
  if (mediaKindOf(type) !== 'image') return { width: null, height: null };
  try {
    const { width, height } = await sharp(buffer, { animated: false }).metadata();
    return { width: width ?? null, height: height ?? null };
  } catch {
    return { width: null, height: null };
  }
}

const SAFE_KEY = /^[\w-]+(\/[\w.-]+)+$/;

/**
 * The bucket key behind a reference to a stored file: its id (the key itself) or its public URL.
 * Null when it points somewhere else (another site, a path of /public).
 */
export const mediaRefKey = (ref: string): string | null => {
  const trimmed = ref.trim();
  const key = /^https?:\/\//.test(trimmed) ? keyFromPublicUrl(trimmed) : trimmed;
  if (!key || !SAFE_KEY.test(key) || key.split('/').includes('..')) return null;
  return key;
};

/** Status and type the public URL (CloudFront) gives for a key; a null status if it can't be reached. */
async function headPublicFile(key: string) {
  try {
    const response = await fetch(publicFileUrl(key), {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return {
      status: response.status,
      contentType: response.ok ? response.headers.get('content-type') : null,
    };
  } catch {
    return { status: null, contentType: null };
  }
}

/**
 * The type of a stored file, or an error that names the key, bucket and region it looked in. When
 * S3 won't answer (a 403 for a missing permission, a region mismatch) the public URL decides, and
 * the S3 error goes to the server log: a file that is online isn't refused because of how the
 * server looks at it.
 */
async function headMedia(key: string): Promise<{ contentType: string | null }> {
  let head;
  try {
    head = await headObject(key);
  } catch (error) {
    if (!(error instanceof S3CheckError)) throw error;
    console.error('media: HeadObject falló, se prueba la url pública', error);
    const cdn = await headPublicFile(key);
    if (cdn.status !== null && cdn.status < 400) return cdn;
    const cdnAnswer = cdn.status ? `respondió ${cdn.status}` : 'no respondió';
    throw new Error(
      `No se pudo comprobar ${key} (${storageLocation()}): S3 dio ${error.code}${error.status ? ` (HTTP ${error.status})` : ''} y la url pública ${cdnAnswer}`,
    );
  }
  if (!head) {
    throw new Error(`El archivo ${key} no existe en el storage del sitio (${storageLocation()})`);
  }
  return head;
}

/**
 * The public URL of a file stored in the bucket, from its id or URL, after checking that it exists
 * and is the kind of file asked for. A path of the site (`/flyers/x.png`, files of /public) is kept
 * as it is when `allowSitePaths`: events loaded before uploads existed point there.
 */
export async function resolveMediaRef(
  ref: string,
  kind: MediaKind,
  { allowSitePaths = false } = {},
): Promise<string> {
  if (allowSitePaths && /^\/[\w./-]+$/.test(ref) && !ref.startsWith('//') && !ref.includes('..'))
    return ref;
  const key = mediaRefKey(ref);
  if (!key) {
    throw new Error(
      `"${ref.slice(0, 80)}" no es un archivo del sitio: subilo primero con upload_file y usá su id o url`,
    );
  }
  const head = await headMedia(key);
  const headKind = head.contentType ? mediaKindOf(head.contentType.split(';')[0].trim()) : null;
  if (headKind !== kind) {
    throw new Error(
      kind === 'pdf' ? `${key} no es un PDF` : `${key} no es una imagen (JPG, PNG, WebP o GIF)`,
    );
  }
  return publicFileUrl(key);
}

export const resolveMediaRefs = (
  refs: string[],
  kind: MediaKind,
  options?: { allowSitePaths?: boolean },
) => Promise.all(refs.map((ref) => resolveMediaRef(ref, kind, options)));
