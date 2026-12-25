import { prismaMock } from '@/test/prisma';
import { mockCookies } from '@/test/cookies';
import {
  approveBlogPost,
  createSocialDraftFromBlogPost,
  rejectBlogPost,
} from './review-blog-posts';

const member = { id: 'user-1', name: 'Ana', role: 'REGULAR' as const };
const admin = { id: 'admin-1', name: 'Admin', role: 'ADMIN' as const };

const loginAs = (user: typeof member | typeof admin) => {
  mockCookies({ sessionId: `session-${user.id}` });
  prismaMock.session.findUnique.mockResolvedValue({ id: 's', userId: user.id, user } as any);
};

const pendingPost = {
  id: 'post-1',
  slug: 'colas-en-postgres',
  title: 'Colas en Postgres',
  summary: 'Cómo armar colas simples y confiables con SKIP LOCKED.',
  tags: ['postgres', 'backend'],
  coverImageUrl: null,
  status: 'PENDING' as const,
  authorId: 'user-1',
  publishedAt: null,
  author: { name: 'Ana' },
};

beforeEach(() => {
  prismaMock.blogPost.findUnique.mockResolvedValue(pendingPost as any);
  prismaMock.notification.create.mockResolvedValue({ id: 'notif-1' } as any);
});

describe('reviewing blog posts', () => {
  it('allows only admins', async () => {
    loginAs(member);
    await expect(approveBlogPost('post-1')).rejects.toThrow('No autorizado');
    await expect(rejectBlogPost('post-1', 'falta info')).rejects.toThrow('No autorizado');
    await expect(createSocialDraftFromBlogPost('post-1', 'LINKEDIN')).rejects.toThrow(
      'No autorizado',
    );
  });

  it('approves a pending post and notifies its author', async () => {
    loginAs(admin);
    prismaMock.blogPost.update.mockResolvedValue({
      ...pendingPost,
      status: 'APPROVED',
      publishedAt: new Date(),
    } as any);

    await expect(approveBlogPost('post-1')).resolves.toEqual({ success: true });
    expect(prismaMock.blogPost.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'post-1' },
        data: expect.objectContaining({
          status: 'APPROVED',
          reviewedById: 'admin-1',
          publishedAt: expect.any(Date),
          reviewNote: null,
        }),
      }),
    );
    expect(prismaMock.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'blog_post_approved',
          userId: 'user-1',
        }),
      }),
    );
  });

  it('rejects a post with an optional note and notifies the author', async () => {
    loginAs(admin);
    prismaMock.blogPost.update.mockResolvedValue({
      ...pendingPost,
      status: 'REJECTED',
      reviewNote: 'Sumá un ejemplo práctico',
    } as any);

    await expect(rejectBlogPost('post-1', 'Sumá un ejemplo práctico')).resolves.toEqual({
      success: true,
    });
    expect(prismaMock.blogPost.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'REJECTED',
          reviewNote: 'Sumá un ejemplo práctico',
        }),
      }),
    );
    expect(prismaMock.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'blog_post_rejected',
          userId: 'user-1',
          message: expect.stringContaining('Sumá un ejemplo práctico'),
        }),
      }),
    );
  });

  it('requires an article to be approved before creating a social media draft', async () => {
    loginAs(admin);
    await expect(createSocialDraftFromBlogPost('post-1', 'LINKEDIN')).resolves.toEqual({
      success: false,
      error: 'Primero aprobá el artículo antes de difundirlo en redes',
    });
    expect(prismaMock.socialPost.create).not.toHaveBeenCalled();
  });

  it('creates a DRAFT SocialPost from an approved blog post', async () => {
    loginAs(admin);
    prismaMock.blogPost.findUnique.mockResolvedValue({
      ...pendingPost,
      status: 'APPROVED',
      publishedAt: new Date(),
    } as any);
    prismaMock.socialPost.create.mockResolvedValue({ id: 'social-1' } as any);

    await expect(createSocialDraftFromBlogPost('post-1', 'LINKEDIN')).resolves.toEqual({
      success: true,
      socialPostId: 'social-1',
    });
    expect(prismaMock.socialPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: 'LINKEDIN',
          status: 'DRAFT',
          createdById: 'admin-1',
          text: expect.stringContaining('/blog/colas-en-postgres'),
        }),
      }),
    );
  });
});
