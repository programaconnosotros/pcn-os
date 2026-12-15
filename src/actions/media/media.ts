'use server';

import { z } from 'zod';
import { createPhoto } from '@/actions/gallery/gallery-actions';
import { setEventCoverPhoto } from '@/actions/events/set-event-cover-photo';
import { requireAdmin } from '@/lib/admin';
import {
  MEDIA_TYPES,
  cleanMedia,
  detectMediaType,
  imageSize,
  maxBytesFor,
  mediaKindOf,
  mediaRefKey,
  newMediaKey,
  resolveMediaRef,
  type MediaType,
} from '@/lib/media-files';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getObjectBuffer, getPresignedPost, publicFileUrl, putImmutableObject } from '@/lib/s3';
import { safeFetch } from '@/lib/safe-fetch';

// Uploads for admins and for Claude through the MCP server (which runs as the token's admin):
// from a public URL, from the file's bytes in base64, or with a signed form for a local file.
// Images and PDFs only, recognized by their bytes.

const MAX_BYTES = Math.max(...(Object.keys(MEDIA_TYPES) as MediaType[]).map(maxBytesFor));
const UNSUPPORTED = 'Solo se pueden subir imágenes (JPG, PNG, WebP, GIF) o PDF';

const describeStored = async (key: string, type: MediaType, body: Buffer) => ({
  id: key,
  url: publicFileUrl(key),
  contentType: type,
  kind: mediaKindOf(type),
  bytes: body.length,
  ...(await imageSize(body, type)),
});

async function storeMedia(buffer: Buffer) {
  const type = detectMediaType(buffer);
  if (!type) throw new Error(UNSUPPORTED);
  if (buffer.length > maxBytesFor(type)) {
    throw new Error(`El archivo pesa más de ${maxBytesFor(type) / 1024 / 1024} MB`);
  }
  let body: Buffer;
  try {
    body = await cleanMedia(buffer, type);
  } catch {
    throw new Error('La imagen está dañada o no se puede leer');
  }
  const key = newMediaKey(type);
  await putImmutableObject(key, body, type);
  return describeStored(key, type, body);
}

const urlSchema = z.url({ protocol: /^https?$/, message: 'Pasá una URL http(s)' }).max(2048);

/** Downloads a file from a public URL and keeps a copy in the site's storage. */
export async function uploadMediaFromUrl(url: string) {
  await requireAdmin();
  await enforceRateLimit('upload');
  const source = urlSchema.parse(url);

  let response;
  try {
    response = await safeFetch(source, {
      maxBytes: MAX_BYTES,
      timeoutMs: 20_000,
      headers: { Accept: 'image/*,application/pdf;q=0.9,*/*;q=0.5' },
    });
  } catch {
    throw new Error('No se pudo descargar el archivo de esa URL');
  }
  if (!response.ok) throw new Error(`La URL respondió ${response.status}`);
  if (!response.body) throw new Error('El archivo de esa URL es demasiado grande o está vacío');
  return storeMedia(response.body);
}

// Base64 of the largest file, with room for line breaks and a data: prefix.
const MAX_BASE64_CHARS = Math.ceil((MAX_BYTES * 4) / 3) + 1024;

/** Keeps a file sent as base64 (with or without its `data:...;base64,` prefix). */
export async function uploadMediaFromBase64(data: string) {
  await requireAdmin();
  await enforceRateLimit('upload');
  const text = z.string().min(1).max(MAX_BASE64_CHARS).parse(data);
  const payload = text.replace(/^data:[\w/+.-]+;base64,/, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(payload)) throw new Error('El base64 no es válido');
  return storeMedia(Buffer.from(payload, 'base64'));
}

const contentTypeSchema = z.enum(Object.keys(MEDIA_TYPES) as [MediaType, ...MediaType[]], {
  message: UNSUPPORTED,
});

/**
 * A signed form to upload a local file straight to the storage (S3 checks its size and type), for
 * clients that can run curl, like Claude Code. The id and url work once the upload finishes.
 */
export async function getMediaUploadForm(contentType: string) {
  await requireAdmin();
  await enforceRateLimit('upload');
  const type = contentTypeSchema.parse(contentType);
  const key = newMediaKey(type);
  const { url, fields } = await getPresignedPost(key, type, maxBytesFor(type));
  return { id: key, url: publicFileUrl(key), upload: { url, fields }, maxBytes: maxBytesFor(type) };
}

const galleryPhotoSchema = z.object({
  takenAt: z.union([z.string(), z.date()]),
  description: z.string().max(500).nullish(),
  eventId: z.string().max(64).nullish(),
  working: z.boolean().default(false),
  cover: z.boolean().default(false),
});

/**
 * Puts an uploaded image in the gallery: a copy goes through the same path as a photo uploaded
 * from /galeria (optimized to WebP, published because an admin added it). With `cover`, it also
 * becomes the cover of its event.
 */
export async function addMediaToGallery(ref: string, input: z.input<typeof galleryPhotoSchema>) {
  await requireAdmin();
  const { cover, ...details } = galleryPhotoSchema.parse(input);
  if (cover && !details.eventId) throw new Error('Para usarla de portada, pasá el evento');

  await resolveMediaRef(ref, 'image');
  const key = mediaRefKey(ref)!;
  const buffer = await getObjectBuffer(key);
  const type = detectMediaType(buffer);
  if (!type || mediaKindOf(type) !== 'image') throw new Error('El archivo no es una imagen');

  // createPhoto deletes the original after optimizing it: it gets a copy, the upload stays.
  const originalKey = `gallery/originals/${crypto.randomUUID()}.${MEDIA_TYPES[type]}`;
  await putImmutableObject(originalKey, buffer, type);
  const photo = await createPhoto(originalKey, details);

  if (cover && details.eventId) await setEventCoverPhoto(details.eventId, photo.id);
  return { ...photo, cover };
}
