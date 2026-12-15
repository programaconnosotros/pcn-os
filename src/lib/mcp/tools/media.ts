import { z } from 'zod';
import {
  addMediaToGallery,
  getMediaUploadForm,
  uploadMediaFromBase64,
  uploadMediaFromUrl,
} from '@/actions/media/media';
import { MEDIA_TYPES, type MediaType } from '@/lib/media-files';
import { defineTool } from '../define';
import { ToolInputError } from '../output';
import { idArg } from '../pagination';

/** How the other tools take a file uploaded here. */
export const mediaRefArg = z
  .string()
  .min(1)
  .max(2048)
  .describe('El id que devolvió upload_file (media/...) o la url del archivo en el sitio.');

const uploadFile = defineTool({
  name: 'upload_file',
  title: 'Subir una imagen o un PDF',
  area: 'archivos',
  kind: 'write',
  description:
    'Guarda una imagen (JPG, PNG, WebP o GIF, hasta 10 MB) o un PDF (hasta 30 MB) en el storage del sitio, desde una URL pública (`url`) o con el archivo en base64 (`base64`, sirve para archivos chicos). Devuelve su `id` y su `url`, que aceptan create_event/update_event (flyerImages, logos de sponsors), add_gallery_photo y las publicaciones de redes. El tipo sale del contenido, no del nombre; a las fotos se les borran los metadatos (GPS incluido). Para un archivo local grande desde Claude Code, usá create_upload_form.',
  input: z.object({
    url: z.string().max(2048).optional().describe('URL http(s) pública del archivo.'),
    base64: z
      .string()
      .max(42_000_000)
      .optional()
      .describe('El archivo en base64, con o sin el prefijo data:...;base64,'),
  }),
  handler: async ({ url, base64 }) => {
    if (!url === !base64) throw new ToolInputError('Pasá url o base64, uno de los dos');
    return url ? uploadMediaFromUrl(url) : uploadMediaFromBase64(base64!);
  },
});

const createUploadForm = defineTool({
  name: 'create_upload_form',
  title: 'Formulario para subir un archivo local',
  area: 'archivos',
  kind: 'write',
  description:
    'Para subir un archivo de la compu (por ejemplo desde Claude Code): devuelve un formulario firmado de S3 que vence en 15 minutos y el comando curl para mandarlo. Cuando curl termina bien (204), el `id` y la `url` que devuelve ya se pueden usar en las otras tools. S3 rechaza un archivo de otro tipo o más pesado que `maxBytes`.',
  input: z.object({
    contentType: z
      .enum(Object.keys(MEDIA_TYPES) as [MediaType, ...MediaType[]])
      .describe('Tipo del archivo a subir.'),
  }),
  handler: async ({ contentType }) => {
    const form = await getMediaUploadForm(contentType);
    const fields = Object.entries(form.upload.fields)
      .map(([name, value]) => `-F '${name}=${value.replace(/'/g, `'\\''`)}'`)
      .join(' ');
    return {
      ...form,
      curl: `curl -sS -o /dev/null -w '%{http_code}\\n' ${fields} -F 'file=@<ruta-del-archivo>' '${form.upload.url}'`,
    };
  },
});

const addGalleryPhoto = defineTool({
  name: 'add_gallery_photo',
  title: 'Agregar una foto a la galería',
  area: 'galería',
  kind: 'write',
  description:
    'Agrega a /galeria una imagen subida con upload_file: se optimiza como cualquier foto subida desde la web y queda publicada. Con `eventId` queda en ese evento, y con `cover: true` además pasa a ser la portada del evento. No avisa a nadie.',
  input: z.object({
    image: mediaRefArg,
    takenAt: z.iso
      .datetime({ offset: true })
      .describe('Cuándo se sacó, ISO 8601 con zona (2026-11-20T19:00:00-03:00).'),
    description: z.string().max(500).optional(),
    eventId: idArg.optional(),
    working: z
      .boolean()
      .default(false)
      .describe('Foto de alguien trabajando (va a la pestaña "trabajando").'),
    cover: z.boolean().default(false).describe('Usarla de portada del evento (pide eventId).'),
  }),
  handler: async ({ image, ...details }) => {
    const photo = await addMediaToGallery(image, details);
    return { ...photo, path: `/galeria/${photo.id}` };
  },
});

export const mediaTools = [uploadFile, createUploadForm, addGalleryPhoto];
