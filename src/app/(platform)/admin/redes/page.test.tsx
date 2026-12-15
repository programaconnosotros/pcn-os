import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { setSocialPostStatus } from '@/actions/social-posts/social-posts';
import { requireAdminPage } from '@/lib/admin';
import { listSocialPosts, type SocialPostRow } from '@/lib/social-posts';
import { mockRouter } from '@/test/dom';
import { renderInPlatform } from '@/test/platform';
import SocialPostsPage, { metadata } from './page';

jest.mock('sonner', () => require('@/test/platform').mockSonner());
jest.mock('@/lib/admin', () => ({ requireAdminPage: jest.fn() }));
jest.mock('@/lib/social-posts', () => ({ listSocialPosts: jest.fn() }));
jest.mock('@/actions/social-posts/social-posts', () => ({ setSocialPostStatus: jest.fn() }));

const post = (overrides: Partial<SocialPostRow>): SocialPostRow => ({
  id: 'p1',
  channel: 'INSTAGRAM_POST',
  title: 'Carrusel meetup',
  text: 'Se viene el meetup\n\nAnotate en el link',
  images: ['https://cdn.example/1.png', 'https://cdn.example/2.png'],
  pdfUrl: null,
  status: 'DRAFT',
  scheduledFor: new Date('2026-12-20T21:00:00Z'),
  publishedUrl: null,
  publishedAt: null,
  approvedAt: null,
  createdAt: new Date('2026-12-14T12:00:00Z'),
  updatedAt: new Date('2026-12-14T12:00:00Z'),
  event: { id: 'e1', name: 'Meetup de diciembre', date: new Date('2026-12-27T22:00:00Z') },
  createdBy: { id: 'u1', name: 'margaret hamilton' },
  approvedBy: null,
  ...overrides,
});

const posts = [
  post({}),
  post({
    id: 'p2',
    channel: 'LINKEDIN',
    title: 'Carrusel de la charla',
    images: [],
    pdfUrl: 'https://cdn.example/charla.pdf',
    status: 'PUBLISHED',
    publishedUrl: 'https://www.linkedin.com/posts/pcn-1',
    approvedBy: { id: 'u2', name: 'grace hopper' },
  }),
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(listSocialPosts).mockResolvedValue({ posts, counts: { DRAFT: 1, PUBLISHED: 1 } });
});

describe('/admin/redes', () => {
  it('is an admin page out of search results', () => {
    expect(metadata.title).toBe('sudo ls ~/admin/redes');
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it('shows the drafts to review with their text, event and images in order', async () => {
    renderInPlatform(await SocialPostsPage());

    expect(requireAdminPage).toHaveBeenCalled();
    expect(screen.getByText('1 para revisar · 1 en marcha o publicadas')).toBeInTheDocument();
    const draft = screen.getByRole('article', { name: 'Carrusel meetup' });
    expect(within(draft).getByText(/Anotate en el link/)).toBeInTheDocument();
    expect(
      within(draft).getByRole('link', { name: 'evento: Meetup de diciembre' }),
    ).toHaveAttribute('href', '/eventos/e1');
    expect(within(draft).getByText('por Margaret Hamilton')).toBeInTheDocument();
    expect(
      within(draft)
        .getAllByRole('img')
        .map((img) => [img.getAttribute('alt'), img.getAttribute('src')]),
    ).toEqual([
      ['Imagen 1 de 2', 'https://cdn.example/1.png'],
      ['Imagen 2 de 2', 'https://cdn.example/2.png'],
    ]);
    expect(
      screen.queryByRole('article', { name: 'Carrusel de la charla' }),
    ).not.toBeInTheDocument();
  });

  it('approves a draft', async () => {
    jest.mocked(setSocialPostStatus).mockResolvedValue({} as never);
    renderInPlatform(await SocialPostsPage());

    await userEvent.click(screen.getByRole('button', { name: 'Aprobar: Carrusel meetup' }));
    expect(setSocialPostStatus).toHaveBeenCalledWith('p1', { status: 'APPROVED' });
    expect(toast.success).toHaveBeenCalledWith('Quedó aprobado');
    expect(mockRouter.refresh).toHaveBeenCalled();
  });

  it('marks a post published with its link', async () => {
    jest.mocked(setSocialPostStatus).mockResolvedValue({} as never);
    renderInPlatform(await SocialPostsPage());

    await userEvent.click(
      screen.getByRole('button', { name: 'Marcar publicada: Carrusel meetup' }),
    );
    await userEvent.type(
      screen.getByLabelText(/link a la publicación/),
      'https://www.instagram.com/p/abc',
    );
    await userEvent.click(screen.getByRole('button', { name: 'guardar' }));
    expect(setSocialPostStatus).toHaveBeenCalledWith('p1', {
      status: 'PUBLISHED',
      publishedUrl: 'https://www.instagram.com/p/abc',
    });
  });

  it('filters by status and network, with the PDF and the published link', async () => {
    renderInPlatform(await SocialPostsPage());

    await userEvent.click(screen.getByRole('button', { name: /--publicadas/ }));
    const published = screen.getByRole('article', { name: 'Carrusel de la charla' });
    expect(within(published).getByRole('link', { name: 'PDF del carrusel' })).toHaveAttribute(
      'href',
      'https://cdn.example/charla.pdf',
    );
    expect(within(published).getByRole('link', { name: /ver publicación/ })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/posts/pcn-1',
    );
    expect(within(published).getByText('aprobó Grace Hopper')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'instagram post' }));
    expect(screen.getByText('No hay publicaciones acá')).toBeInTheDocument();
  });

  it('shows an error when the status cannot change', async () => {
    jest.mocked(setSocialPostStatus).mockRejectedValue(new Error('Publicación no encontrada'));
    renderInPlatform(await SocialPostsPage());
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar: Carrusel meetup' }));
    expect(toast.error).toHaveBeenCalled();
    expect(mockRouter.refresh).not.toHaveBeenCalled();
  });

  it('sends everyone else away before reading anything', async () => {
    jest.mocked(requireAdminPage).mockRejectedValueOnce(new Error('NEXT_REDIRECT:/'));
    await expect(SocialPostsPage()).rejects.toThrow('NEXT_REDIRECT:/');
    expect(listSocialPosts).not.toHaveBeenCalled();
  });
});
