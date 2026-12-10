import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FeedItem } from '@/lib/feed';
import { renderInPlatform } from '@/test/platform';
import { mockRouter } from '@/test/dom';
import { useRealtime } from '@/components/realtime/use-realtime';
import { toast } from 'sonner';
import { hideFeedItem, showFeedItem } from '@/actions/feed/hidden-feed-items';
import { FeedClient } from './feed-client';

jest.mock('sonner', () => require('@/test/platform').mockSonner());
jest.mock('@/components/realtime/use-realtime', () => ({ useRealtime: jest.fn() }));
jest.mock('@/actions/feed/hidden-feed-items', () => ({
  hideFeedItem: jest.fn(),
  showFeedItem: jest.fn(),
}));

const mockMarks: Record<string, Set<string>> = {};
const mockSet = jest.fn();
jest.mock('@/hooks/use-content-marks', () => ({
  useContentMarks: (contentType: string) => ({
    ids: (mark: string) => mockMarks[`${contentType}:${mark}`] ?? new Set(),
    set: (changes: unknown) => mockSet(contentType, changes),
    toggle: (contentId: string, mark: string) =>
      mockSet(contentType, [{ contentId, mark, value: true }]),
    isAuthenticated: true,
    isLoading: false,
  }),
}));

const items: FeedItem[] = [
  {
    id: '1',
    kind: 'evento',
    day: '2025-03-10',
    sortKey: '2025-03-10T20:00',
    title: 'Meetup de marzo',
    description: 'Charlas y pizza',
    href: '/eventos/1',
    meta: 'Córdoba',
  },
  {
    id: '2',
    kind: 'fotos',
    day: '2025-03-10',
    sortKey: '2025-03-10T10:00',
    title: '12 fotos nuevas',
    href: '/galeria',
    thumbs: [
      { id: 't1', src: '/f1.jpg' },
      { id: 't2', src: '/f2.jpg' },
    ],
  },
  {
    id: '3',
    kind: 'conversacion',
    day: '2025-03-09',
    sortKey: '2025-03-09',
    title: 'Hablamos de IA',
    href: '/conversaciones',
    tag: 'evento',
  },
  {
    id: '4',
    kind: 'changelog',
    day: '2025-03-01',
    sortKey: '2025-03-01',
    title: 'Nuevo feed',
    href: '/changelog',
  },
];

const days = () => Array.from(document.querySelectorAll('section time'), (t) => t.textContent);

// Interaction tests run slowly when the whole suite shares a busy machine
jest.setTimeout(20_000);

describe('FeedClient', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockMarks)) delete mockMarks[key];
    mockSet.mockClear();
  });

  it('groups items by day with friendly labels', () => {
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);

    expect(days()).toEqual(['hoy', 'ayer', expect.stringMatching(/sábado.*1.*marzo/)]);
    const meetup = screen.getByRole('link', { name: /Meetup de marzo/ });
    expect(meetup).toHaveAttribute('href', '/eventos/1');
    expect(meetup).toHaveTextContent('eventoCórdoba');
    expect(meetup).toHaveTextContent('Charlas y pizza');
    expect(
      within(screen.getByRole('link', { name: /12 fotos/ })).getAllByRole('presentation'),
    ).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Hablamos de IA/ })).toHaveTextContent(/^evento/);
    expect(screen.getByRole('link', { name: /Nuevo feed/ })).toHaveTextContent('changelog');
  });

  it('only offers filters for kinds with items and filters by them', async () => {
    const user = userEvent.setup();
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '[todo]',
      '[eventos]',
      '[fotos]',
      '[conversaciones]',
      '[plataforma]',
    ]);
    await user.click(screen.getByRole('tab', { name: /fotos/ }));

    expect(screen.getByRole('tab', { name: /fotos/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('link').filter((link) => link.closest('section'))).toHaveLength(1);
    expect(days()).toEqual(['hoy']);
  });

  it('shows an empty feed', () => {
    renderInPlatform(<FeedClient items={[]} today="2025-03-10" />);

    expect(screen.getByText('Nada nuevo por acá todavía')).toBeInTheDocument();
  });

  it('announces live news in a banner that refreshes the feed', async () => {
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);
    expect(screen.queryByText(/novedad/)).not.toBeInTheDocument();
    const [topics, onMessage] = jest.mocked(useRealtime).mock.lastCall!;
    expect(topics).toEqual(['feed']);

    act(() => onMessage({ topic: 'feed' }));
    expect(screen.getByRole('button', { name: /hay 1 novedad/ })).toBeInTheDocument();
    act(() => onMessage({ topic: 'feed' }));
    await userEvent.click(screen.getByRole('button', { name: /hay 2 novedades/ }));
    expect(mockRouter.refresh).toHaveBeenCalled();
    expect(screen.queryByText(/novedades/)).not.toBeInTheDocument();
  });

  it('lets only admins hide an item for everyone, with an undo', async () => {
    const { unmount } = renderInPlatform(<FeedClient items={items} today="2025-03-10" />);
    expect(screen.queryByRole('button', { name: /Ocultar del feed/ })).not.toBeInTheDocument();
    unmount();

    renderInPlatform(<FeedClient items={items} today="2025-03-10" isAdmin />);
    expect(screen.getAllByRole('button', { name: /Ocultar del feed/ })).toHaveLength(items.length);
    await userEvent.click(
      screen.getByRole('button', { name: 'Ocultar del feed: Meetup de marzo' }),
    );

    expect(hideFeedItem).toHaveBeenCalledWith({
      itemId: '1',
      title: 'Meetup de marzo',
      href: '/eventos/1',
    });
    expect(mockRouter.refresh).toHaveBeenCalled();
    const [message, options] = jest.mocked(toast.success).mock.lastCall!;
    expect(message).toBe('Lo sacaste del feed');
    await act(async () =>
      (options as unknown as { action: { onClick: () => void } }).action.onClick(),
    );
    expect(showFeedItem).toHaveBeenCalledWith('1');
  });

  const talk: FeedItem = {
    id: 'recomendacion-r1',
    kind: 'charla',
    tag: 'charla recomendada',
    day: '2025-03-10',
    sortKey: '2025-03-10T21:00',
    title: 'Charla de JSConf',
    meta: 'Ana · JSConf',
    href: '/charlas?tab=externas',
    media: { type: 'youtube', videoId: 'SlGRN8jh2RI', durationSeconds: 1800 },
    mark: { contentType: 'video', contentId: 'SlGRN8jh2RI' },
  };
  const article: FeedItem = {
    id: 'recomendacion-r2',
    kind: 'lectura',
    tag: 'artículo',
    day: '2025-03-10',
    sortKey: '2025-03-10T20:30',
    title: 'Un artículo',
    href: '/lectura',
    url: 'https://example.com/a',
    media: { type: 'image', src: 'https://example.com/avatar.png', shape: 'avatar' },
    mark: { contentType: 'article', contentId: '42' },
  };

  it('plays a recommended talk right on the feed and saves it for later', async () => {
    const user = userEvent.setup();
    renderInPlatform(<FeedClient items={[talk, ...items]} today="2025-03-10" />);

    const row = screen.getByRole('article');
    expect(row).toHaveTextContent('charla recomendada');
    expect(within(row).getByText('30:00')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Charla de JSConf' })).toHaveAttribute(
      'href',
      '/charlas?tab=externas',
    );

    await user.click(screen.getByRole('button', { name: 'Reproducir Charla de JSConf' }));
    expect(within(row).getByTitle('Charla de JSConf')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/SlGRN8jh2RI?autoplay=1&rel=0',
    );

    await user.click(within(row).getByTitle('Guardar para ver después'));
    expect(mockSet).toHaveBeenLastCalledWith('video', [
      { contentId: 'SlGRN8jh2RI', mark: 'later', value: true },
    ]);
  });

  it('marks a watched video, taking it off "ver después"', async () => {
    mockMarks['video:later'] = new Set(['SlGRN8jh2RI']);
    renderInPlatform(<FeedClient items={[talk]} today="2025-03-10" />);

    await userEvent.click(screen.getByTitle('Marcar como visto'));
    expect(mockSet).toHaveBeenLastCalledWith('video', [
      { contentId: 'SlGRN8jh2RI', mark: 'watched', value: true },
      { contentId: 'SlGRN8jh2RI', mark: 'later', value: false },
    ]);
  });

  it('shows what was already watched or read', () => {
    mockMarks['video:watched'] = new Set(['SlGRN8jh2RI']);
    mockMarks['article:read'] = new Set(['42']);
    renderInPlatform(<FeedClient items={[talk, article]} today="2025-03-10" />);

    const [talkRow, articleRow] = screen.getAllByRole('article');
    expect(talkRow).toHaveTextContent('✓ visto');
    expect(articleRow).toHaveTextContent('✓ leído');
  });

  it('saves an article to read and links to it outside the site', async () => {
    const user = userEvent.setup();
    renderInPlatform(<FeedClient items={[article]} today="2025-03-10" />);

    expect(screen.getByRole('link', { name: /abrir/ })).toHaveAttribute(
      'href',
      'https://example.com/a',
    );
    await user.click(screen.getByTitle('Guardar para leer'));
    expect(mockSet).toHaveBeenLastCalledWith('article', [
      { contentId: '42', mark: 'saved', value: true },
    ]);
    await user.click(screen.getByTitle('Marcar como leído'));
    expect(mockSet).toHaveBeenLastCalledWith('article', [
      { contentId: '42', mark: 'read', value: true },
    ]);
  });
});
