import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import sharp from 'sharp';
import { safeFetch } from '@/lib/safe-fetch';

// The pictures that go into an exported image. Satori (behind next/og) only reads PNG and JPEG,
// and the photos of the gallery, the flyers and the logo are WebP: each is converted here. Any
// failure gives null, so an image is drawn without its picture instead of failing.

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 5000;
/** Wider than the picture is ever drawn (the image is 1080 px wide). */
const MAX_WIDTH = 1200;

const PUBLIC_DIR = join(process.cwd(), 'public');

const readSource = async (src: string): Promise<Buffer | null> => {
  if (/^https?:\/\//.test(src)) {
    // A flyer's URL was typed by whoever made the event: safeFetch keeps it off the internal
    // network and stops reading past MAX_BYTES.
    const response = await safeFetch(src, { timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });
    return response.ok && response.body ? Buffer.from(response.body) : null;
  }
  if (!src.startsWith('/')) return null;
  const file = normalize(join(PUBLIC_DIR, decodeURIComponent(src)));
  if (!file.startsWith(`${PUBLIC_DIR}${sep}`)) return null;
  const buffer = await readFile(file);
  return buffer.byteLength <= MAX_BYTES ? buffer : null;
};

/** Any picture sharp can read (WebP, AVIF, PNG, JPEG...), as a PNG or JPEG data URL. */
export const toDataUrl = async (input: Buffer, as: 'png' | 'jpeg'): Promise<string> => {
  const image = sharp(input, { failOn: 'none' })
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true });
  const output =
    as === 'png'
      ? await image.png().toBuffer()
      : await image.flatten({ background: '#000000' }).jpeg({ quality: 88 }).toBuffer();
  return `data:image/${as};base64,${output.toString('base64')}`;
};

/**
 * Loads a picture for an exported image: a remote URL or a path of `public/`. PNG keeps the
 * transparency (the logo); JPEG is for photos and flyers. Null when it can't be had.
 */
export async function loadExportPicture(
  src: string | null | undefined,
  as: 'png' | 'jpeg',
): Promise<string | null> {
  if (!src) return null;
  try {
    const buffer = await readSource(src);
    return buffer ? await toDataUrl(buffer, as) : null;
  } catch {
    // Network error, missing file or a picture sharp can't read: draw without it.
    return null;
  }
}
