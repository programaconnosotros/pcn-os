import { prismaMock } from '@/test/prisma';
import { mockCookies } from '@/test/cookies';
import { createNews, deleteNews, updateNews } from './news';

const loginAs = (role: 'ADMIN' | 'REGULAR') => {
  mockCookies({ sessionId: 's1' });
  prismaMock.session.findUnique.mockResolvedValue({
    id: 's1',
    userId: 'u1',
    user: { id: 'u1', role },
  } as any);
};

const news = {
  title: 'Salió Node 26',
  body: 'Con **muchas** novedades:\n\n- una\n- otra',
  sourceUrl: 'https://nodejs.org/en/blog',
  sourceName: 'Blog de Node.js',
};

describe('news actions', () => {
  it('are only for admins', async () => {
    mockCookies();
    await expect(createNews(news)).rejects.toThrow('No autorizado');

    loginAs('REGULAR');
    await expect(createNews(news)).rejects.toThrow('No tenés permisos');
    await expect(updateNews('n1', news)).rejects.toThrow('No tenés permisos');
    await expect(deleteNews('n1')).rejects.toThrow('No tenés permisos');
    expect(prismaMock.news.create).not.toHaveBeenCalled();
    expect(prismaMock.news.update).not.toHaveBeenCalled();
    expect(prismaMock.news.delete).not.toHaveBeenCalled();
  });

  it('publishes a news item in the name of the admin, keeping its markdown', async () => {
    loginAs('ADMIN');
    prismaMock.news.create.mockResolvedValue({ id: 'n1', published: true } as any);

    await expect(createNews(news)).resolves.toEqual({ id: 'n1', published: true });
    expect(prismaMock.news.create).toHaveBeenCalledWith({
      data: { ...news, published: true, authorId: 'u1' },
      select: { id: true, published: true },
    });
  });

  it('only takes http(s) sources and leaves empty ones out', async () => {
    loginAs('ADMIN');
    await expect(createNews({ ...news, sourceUrl: 'javascript:alert(1)' })).rejects.toThrow();
    expect(prismaMock.news.create).not.toHaveBeenCalled();

    prismaMock.news.create.mockResolvedValue({ id: 'n2', published: false } as any);
    await createNews({ ...news, sourceUrl: '', sourceName: '', published: false });
    expect(prismaMock.news.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sourceUrl: null, sourceName: null, published: false }),
      }),
    );
  });

  it('edits and deletes a news item', async () => {
    loginAs('ADMIN');
    await updateNews('n1', { ...news, title: 'Salió Node 26 LTS' });
    expect(prismaMock.news.update).toHaveBeenCalledWith({
      where: { id: 'n1' },
      data: { ...news, title: 'Salió Node 26 LTS', published: true },
      select: { id: true },
    });

    await deleteNews('n1');
    expect(prismaMock.news.delete).toHaveBeenCalledWith({
      where: { id: 'n1' },
      select: { id: true },
    });
  });
});
