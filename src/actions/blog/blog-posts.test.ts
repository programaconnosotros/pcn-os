import { prismaMock } from '@/test/prisma';
import { mockCookies } from '@/test/cookies';
import { resetRateLimits } from '@/lib/rate-limit';
import { createBlogPost, deleteBlogPost, updateBlogPost } from './blog-posts';

const member = { id: 'user-1', name: 'Ana', role: 'REGULAR' as const };
const otherMember = { id: 'user-2', name: 'Luis', role: 'REGULAR' as const };
const admin = { id: 'admin-1', name: 'Admin', role: 'ADMIN' as const };

const loginAs = (user: typeof member | typeof admin) => {
  mockCookies({ sessionId: `session-${user.id}` });
  prismaMock.session.findUnique.mockResolvedValue({ id: 's', userId: user.id, user } as any);
};

const validInput = {
  title: 'Cómo diseñamos colas en Postgres',
  summary: 'Repasamos SKIP LOCKED, reintentos con backoff y métricas básicas.',
  content: 'Un artículo técnico completo sobre colas en PostgreSQL. '.repeat(4),
  tags: ['postgres', 'backend'],
  coverImageUrl: null,
};

beforeEach(() => {
  resetRateLimits();
  prismaMock.user.findMany.mockResolvedValue([{ id: 'admin-1' }] as any);
  prismaMock.notification.createMany.mockResolvedValue({ count: 1 } as any);
  prismaMock.blogPost.findUnique.mockResolvedValue(null);
});

describe('blog-posts actions', () => {
  it('requires authentication to create, update or delete', async () => {
    mockCookies();
    await expect(createBlogPost(validInput)).resolves.toEqual({
      success: false,
      error: 'Iniciá sesión para escribir un artículo',
    });
    await expect(updateBlogPost('post-1', validInput)).resolves.toEqual({
      success: false,
      error: 'Iniciá sesión para editar el artículo',
    });
    await expect(deleteBlogPost('post-1')).resolves.toEqual({
      success: false,
      error: 'Iniciá sesión para eliminar el artículo',
    });
  });

  it('queues member articles as PENDING and notifies admins', async () => {
    loginAs(member);
    prismaMock.blogPost.create.mockResolvedValue({
      id: 'post-1',
      slug: 'como-disenamos-colas-en-postgres',
      status: 'PENDING',
      title: validInput.title,
      publishedAt: null,
    } as any);

    const result = await createBlogPost(validInput);
    expect(result).toEqual({
      success: true,
      id: 'post-1',
      slug: 'como-disenamos-colas-en-postgres',
      status: 'PENDING',
    });
    expect(prismaMock.blogPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PENDING',
          authorId: 'user-1',
          slug: 'como-disenamos-colas-en-postgres',
        }),
      }),
    );
    expect(prismaMock.notification.createMany).toHaveBeenCalled();
  });

  it('publishes admin articles directly as APPROVED', async () => {
    loginAs(admin);
    prismaMock.blogPost.create.mockResolvedValue({
      id: 'post-2',
      slug: 'como-disenamos-colas-en-postgres',
      status: 'APPROVED',
      title: validInput.title,
      publishedAt: new Date(),
    } as any);

    const result = await createBlogPost(validInput);
    expect(result).toEqual({
      success: true,
      id: 'post-2',
      slug: 'como-disenamos-colas-en-postgres',
      status: 'APPROVED',
    });
    expect(prismaMock.blogPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED',
          reviewedById: 'admin-1',
          reviewedAt: expect.any(Date),
          publishedAt: expect.any(Date),
        }),
      }),
    );
    expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
  });

  it('adds a numeric suffix when a slug is already taken', async () => {
    loginAs(member);
    prismaMock.blogPost.findUnique
      .mockResolvedValueOnce({ id: 'existing' } as any)
      .mockResolvedValueOnce(null);
    prismaMock.blogPost.create.mockResolvedValue({
      id: 'post-3',
      slug: 'como-disenamos-colas-en-postgres-2',
      status: 'PENDING',
      title: validInput.title,
      publishedAt: null,
    } as any);

    const result = await createBlogPost(validInput);
    expect(result.success).toBe(true);
    if (result.success) expect(result.slug).toBe('como-disenamos-colas-en-postgres-2');
  });

  it('prevents non-owners from editing or deleting someone else article', async () => {
    loginAs(otherMember);
    prismaMock.blogPost.findUnique.mockResolvedValue({
      id: 'post-1',
      slug: 'mi-post',
      authorId: 'user-1',
      status: 'APPROVED',
      publishedAt: new Date(),
    } as any);

    await expect(updateBlogPost('post-1', validInput)).resolves.toEqual({
      success: false,
      error: 'No tenés permiso para editar este artículo',
    });
    await expect(deleteBlogPost('post-1')).resolves.toEqual({
      success: false,
      error: 'No tenés permiso para eliminar este artículo',
    });
  });

  it('resets an APPROVED article back to PENDING when a non-admin author edits it', async () => {
    loginAs(member);
    prismaMock.blogPost.findUnique.mockResolvedValue({
      id: 'post-1',
      slug: 'mi-post',
      authorId: 'user-1',
      status: 'APPROVED',
      publishedAt: new Date('2026-12-20'),
    } as any);
    prismaMock.blogPost.update.mockResolvedValue({
      slug: 'mi-post',
      status: 'PENDING',
    } as any);

    const result = await updateBlogPost('post-1', validInput);
    expect(result).toEqual({ success: true, slug: 'mi-post', status: 'PENDING' });
    expect(prismaMock.blogPost.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PENDING',
          publishedAt: null,
          reviewedById: null,
          reviewedAt: null,
        }),
      }),
    );
    expect(prismaMock.notification.createMany).toHaveBeenCalled();
  });
});
