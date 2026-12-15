import prisma from '@/lib/prisma';
import { headObject, publicFileUrl } from '@/lib/s3';
import { listSocialPosts } from '@/lib/social-posts';
import { actAs } from '@/test/db/fixtures';
import { quickUser } from '@/test/db/actions-fixtures';
import { createSocialPost, setSocialPostStatus, updateSocialPost } from './social-posts';

// Social media posts against a real Postgres: saving them with pieces from the storage, editing,
// moving them along and what /admin/redes lists. S3 is faked: only headObject is asked.

jest.mock('@/lib/s3', () => ({
  ...jest.requireActual('@/lib/s3'),
  headObject: jest.fn(async (key: string) =>
    key.includes('missing')
      ? null
      : { size: 10, contentType: key.endsWith('.pdf') ? 'application/pdf' : 'image/png' },
  ),
}));

const asAdmin = async () => {
  const admin = await quickUser({ role: 'ADMIN' });
  await actAs(admin.id);
  return admin;
};

it('saves a carousel as a draft with its images in order, as public URLs', async () => {
  const admin = await asAdmin();
  const post = await createSocialPost({
    channel: 'INSTAGRAM_POST',
    title: 'Meetup diciembre',
    text: 'Se viene el último meetup del año 🎉',
    images: ['media/2026-12/2.png', publicFileUrl('media/2026-12/1.png')],
  });

  expect(post).toMatchObject({
    status: 'DRAFT',
    images: [publicFileUrl('media/2026-12/2.png'), publicFileUrl('media/2026-12/1.png')],
    createdBy: { id: admin.id },
    approvedAt: null,
  });
  const { posts, counts } = await listSocialPosts({ status: 'DRAFT' });
  expect(posts.map(({ id }) => id)).toContain(post.id);
  expect(counts.DRAFT).toBeGreaterThanOrEqual(1);
});

it('refuses pieces outside the storage, a PDF off LinkedIn and an unknown event', async () => {
  await asAdmin();
  await expect(
    createSocialPost({ channel: 'LINKEDIN', images: ['https://evil.example/a.png'] }),
  ).rejects.toThrow('no es un archivo del sitio');
  await expect(
    createSocialPost({ channel: 'LINKEDIN', images: ['media/2026-12/missing.png'] }),
  ).rejects.toThrow('no existe');
  await expect(
    createSocialPost({ channel: 'INSTAGRAM_POST', pdfUrl: 'media/2026-12/doc.pdf' }),
  ).rejects.toThrow('El PDF es solo para LinkedIn');
  await expect(
    createSocialPost({
      channel: 'INSTAGRAM_POST',
      images: Array.from({ length: 11 }, (_, i) => `media/2026-12/${i}.png`),
    }),
  ).rejects.toThrow('En instagram post van hasta 10 imágenes');
  await expect(createSocialPost({ channel: 'LINKEDIN', eventId: 'no-such-event' })).rejects.toThrow(
    'Evento no encontrado',
  );
});

it('edits only what changes and keeps the LinkedIn PDF as a URL', async () => {
  await asAdmin();
  const event = await prisma.event.create({
    data: { name: 'Charla', description: 'Una charla', date: new Date(), isOnline: true },
  });
  const post = await createSocialPost({ channel: 'LINKEDIN', text: 'Primera versión' });
  jest.mocked(headObject).mockClear();

  const { post: updated, updated: fields } = await updateSocialPost(post.id, {
    pdfUrl: 'media/2026-12/carrusel.pdf',
    eventId: event.id,
  });
  expect(fields).toEqual(['pdfUrl', 'eventId']);
  expect(updated).toMatchObject({
    text: 'Primera versión',
    pdfUrl: publicFileUrl('media/2026-12/carrusel.pdf'),
    event: { id: event.id },
  });

  const again = await updateSocialPost(post.id, { text: 'Segunda versión' });
  expect(again.post.pdfUrl).toBe(publicFileUrl('media/2026-12/carrusel.pdf'));
  // The unchanged PDF isn't checked again.
  expect(headObject).toHaveBeenCalledTimes(1);

  await expect(updateSocialPost(post.id, { images: ['media/2026-12/a.png'] })).rejects.toThrow(
    'imágenes o un PDF',
  );
  const cleared = await updateSocialPost(post.id, { pdfUrl: null, eventId: null });
  expect(cleared.post).toMatchObject({ pdfUrl: null, event: null });
});

it('approves, schedules, publishes and goes back to draft', async () => {
  const admin = await asAdmin();
  const post = await createSocialPost({ channel: 'INSTAGRAM_STORY' });

  await expect(setSocialPostStatus(post.id, { status: 'SCHEDULED' })).rejects.toThrow(
    'Para programarla, pasá la fecha',
  );

  const approved = await setSocialPostStatus(post.id, { status: 'APPROVED' });
  expect(approved).toMatchObject({ status: 'APPROVED', approvedBy: { id: admin.id } });

  // Another admin schedules it: the approval stays with the first one.
  await asAdmin();
  const scheduled = await setSocialPostStatus(post.id, {
    status: 'SCHEDULED',
    scheduledFor: '2026-12-20T18:00:00-03:00',
  });
  expect(scheduled).toMatchObject({
    status: 'SCHEDULED',
    scheduledFor: new Date('2026-12-20T21:00:00Z'),
    approvedBy: { id: admin.id },
  });

  const published = await setSocialPostStatus(post.id, {
    status: 'PUBLISHED',
    publishedUrl: 'https://www.instagram.com/stories/pcn/1',
  });
  expect(published.publishedAt).toBeInstanceOf(Date);
  expect(published.publishedUrl).toBe('https://www.instagram.com/stories/pcn/1');

  const draft = await setSocialPostStatus(post.id, { status: 'DRAFT' });
  expect(draft).toMatchObject({ status: 'DRAFT', approvedAt: null, publishedAt: null });

  await expect(
    setSocialPostStatus(post.id, { status: 'PUBLISHED', publishedUrl: 'javascript:alert(1)' }),
  ).rejects.toThrow('Poné un link https');
});

it('is only for admins', async () => {
  const member = await quickUser();
  await actAs(member.id);
  await expect(createSocialPost({ channel: 'LINKEDIN' })).rejects.toThrow('No autorizado');
  await expect(setSocialPostStatus('x', { status: 'APPROVED' })).rejects.toThrow('No autorizado');
});
