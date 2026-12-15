import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FeedItem } from '@/lib/feed';
import { renderInPlatform } from '@/test/platform';
import { mockRouter } from '@/test/dom';
import { useRealtime } from '@/components/realtime/use-realtime';
import { toast } from 'sonner';
import { hideFeedItem, showFeedItem } from '@/actions/feed/hidden-feed-items';
import { FEED_ROWS_PER_PAGE, FeedClient } from './feed-client';

jest.mock('sonner', () => require('@/test/platform').mockSonner());
jest.mock('@/components/realtime/use-realtime', () => ({ useRealtime: jest.fn() }));
jest.mock('@/actions/feed/hidden-feed-items', () => ({
  hideFeedItem: jest.fn(),
  showFeedItem: jest.fn(),
}));

// A failing test that faked the clock mustn't leave it fake for the next ones.
afterEach(() => jest.useRealTimers());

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
      '[todo4]',
      '[eventos1]',
      '[fotos1]',
      '[conversaciones1]',
      '[plataforma1]',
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

  it('refreshes itself on live news and highlights only what arrived', () => {
    jest.useFakeTimers();
    const { rerender } = renderInPlatform(<FeedClient items={items} today="2025-03-10" />);
    const [topics, onMessage] = jest.mocked(useRealtime).mock.lastCall!;
    expect(topics).toEqual(['feed']);
    expect(document.querySelector('[data-fresh]')).toBeNull();

    act(() => onMessage({ topic: 'feed' }));
    act(() => onMessage({ topic: 'feed' }));
    act(() => jest.advanceTimersByTime(1_000));
    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/novedad/)).not.toBeInTheDocument();

    // The refreshed list: one item came in and the event was deleted.
    const arrived: FeedItem = {
      id: 'foro-nuevo',
      kind: 'foro',
      day: '2025-03-10',
      sortKey: '2025-03-10T21:00',
      title: 'Un tema nuevo',
      href: '/foro/tema/nuevo',
    };
    rerender(<FeedClient items={[arrived, ...items.slice(1)]} today="2025-03-10" />);
    expect(screen.queryByText('Meetup de marzo')).not.toBeInTheDocument();
    const fresh = [...document.querySelectorAll('[data-fresh]')];
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toHaveTextContent('Un tema nuevo');

    // A refresh that only takes something away keeps the last highlight.
    rerender(<FeedClient items={[arrived, ...items.slice(2)]} today="2025-03-10" />);
    expect(document.querySelectorAll('[data-fresh]')).toHaveLength(1);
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

  describe('with a long feed', () => {
    // One item a day, of a different kind each, so nothing folds: 40 days back from 2025-03-10.
    const kinds = ['evento', 'fotos', 'conversacion', 'changelog'] as const;
    const long: FeedItem[] = Array.from({ length: 40 }, (_, i) => {
      const day = new Date(Date.UTC(2025, 2, 10 - i)).toISOString().slice(0, 10);
      return {
        id: `d${i}`,
        kind: kinds[i % kinds.length],
        day,
        sortKey: day,
        title: `Cosa ${i}`,
        href: `/x/${i}`,
      };
    });
    let trigger = () => {};
    const original = globalThis.IntersectionObserver;
    beforeEach(() => {
      Element.prototype.scrollIntoView = jest.fn();
      globalThis.IntersectionObserver = class {
        callback: IntersectionObserverCallback;
        constructor(callback: IntersectionObserverCallback) {
          this.callback = callback;
        }
        observe(target: Element) {
          // Only the feed's own sentinel: other parts of the page observe things too.
          if (!target.textContent?.includes('cargando días')) return;
          trigger = () =>
            this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
        }
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
      } as unknown as typeof IntersectionObserver;
    });
    afterEach(() => {
      globalThis.IntersectionObserver = original;
    });

    it('mounts the first days and the older ones as the reader nears the end', () => {
      renderInPlatform(<FeedClient items={long} today="2025-03-10" />);

      expect(days()).toHaveLength(FEED_ROWS_PER_PAGE);
      expect(screen.getByText(/cargando días anteriores… 25\/40/)).toBeInTheDocument();
      expect(screen.queryByText(/-- EOF --/)).not.toBeInTheDocument();

      act(() => trigger());
      expect(days()).toHaveLength(40);
      expect(screen.getByText(/-- EOF --/)).toBeInTheDocument();
    });

    it('mounts down to a day picked in the pulse and scrolls to it', async () => {
      const user = userEvent.setup();
      renderInPlatform(<FeedClient items={long} today="2025-03-10" />);
      const pulse = screen.getByRole('region', { name: 'Pulso de la comunidad' });

      await user.click(within(pulse).getByRole('button', { name: /^1 cosa · lunes, 3 feb/ }));
      expect(screen.getByRole('link', { name: /Cosa 35/ })).toBeInTheDocument();
      expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });
  });

  it('shows the pulse of the community: counts, the activity map and what the feed is made of', async () => {
    const user = userEvent.setup();
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);

    const pulse = screen.getByRole('region', { name: 'Pulso de la comunidad' });
    const stat = (label: string) => within(pulse).getByText(label).parentElement;
    expect(stat('hoy')).toHaveTextContent('02');
    expect(stat('7 días')).toHaveTextContent('03');
    expect(stat('racha')).toHaveTextContent('02');

    const map = within(pulse).getByRole('group', { name: 'Actividad por día' });
    expect(within(map).getByRole('button', { name: /^2 cosas · lunes, 10/ })).toBeEnabled();
    expect(within(map).getByRole('button', { name: /^nada · martes, 4 mar/ })).toBeDisabled();

    // A kind in the mix filters the feed by it.
    await user.click(within(pulse).getByRole('button', { name: 'Ver fotos' }));
    expect(screen.getByRole('tab', { name: /fotos/ })).toHaveAttribute('aria-selected', 'true');
    expect(days()).toEqual(['hoy']);
  });

  it('marks what arrived since the last visit and moves the mark forward', () => {
    localStorage.setItem('pcn:feed:last-seen', '2025-03-09T12:00');
    const { unmount } = renderInPlatform(<FeedClient items={items} today="2025-03-10" />);

    expect([...document.querySelectorAll('[data-new]')].map((row) => row.textContent)).toEqual([
      expect.stringContaining('Meetup de marzo'),
      expect.stringContaining('12 fotos'),
    ]);
    expect(screen.getByRole('button', { name: /2 nuevas desde tu última visita/ })).toBeVisible();
    expect(screen.getByText('▲ nuevo desde tu última visita')).toBeInTheDocument();
    expect(localStorage.getItem('pcn:feed:last-seen')).toBe('2025-03-10T20:00');
    unmount();

    // The next visit has nothing new.
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);
    expect(document.querySelector('[data-new]')).toBeNull();
    localStorage.clear();
  });

  it('moves a cursor over the items with j and k and opens one with enter', async () => {
    const user = userEvent.setup();
    renderInPlatform(<FeedClient items={items} today="2025-03-10" />);
    const cursor = () => document.querySelector('[data-cursor]');

    await user.keyboard('j');
    expect(cursor()).toHaveTextContent('Meetup de marzo');
    await user.keyboard('jj');
    expect(cursor()).toHaveTextContent('Hablamos de IA');
    await user.keyboard('k');
    expect(cursor()).toHaveTextContent('12 fotos');

    const link = within(cursor() as HTMLElement).getByRole('link');
    const opened = jest.fn((event: Event) => event.preventDefault());
    link.addEventListener('click', opened);
    await user.keyboard('{Enter}');
    expect(opened).toHaveBeenCalled();

    await user.keyboard('{Escape}');
    expect(cursor()).toBeNull();
  });

  it('folds a kind that fills a day after its first few and opens it in place', async () => {
    const user = userEvent.setup();
    const chats: FeedItem[] = Array.from({ length: 6 }, (_, i) => ({
      id: `chat-${i}`,
      kind: 'conversacion',
      day: '2025-03-10',
      sortKey: `2025-03-10T1${9 - i}:00`,
      title: `Charla ${i}`,
      href: `/conversaciones/${i}`,
    }));
    renderInPlatform(<FeedClient items={[...chats, items[0]]} today="2025-03-10" />);
    const titles = () =>
      screen.queryAllByRole('link', { name: /Charla \d/ }).map((l) => l.textContent);

    expect(titles()).toHaveLength(3);
    expect(screen.getByText('[7]')).toBeInTheDocument();
    // Other kinds of the same day still show.
    expect(screen.getByRole('link', { name: /Meetup de marzo/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /3 conversaciones más de este día/ }));
    expect(titles()).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: /mostrar menos conversaciones/ }));
    expect(titles()).toHaveLength(3);

    // Filtering by the kind shows it whole.
    await user.click(screen.getByRole('tab', { name: /conversaciones/ }));
    expect(titles()).toHaveLength(6);
    expect(screen.queryByRole('button', { name: /más de este día/ })).not.toBeInTheDocument();
  });

  it("doesn't fold a kind for a single extra item", () => {
    const chats: FeedItem[] = Array.from({ length: 4 }, (_, i) => ({
      id: `chat-${i}`,
      kind: 'conversacion',
      day: '2025-03-10',
      sortKey: `2025-03-10T1${9 - i}:00`,
      title: `Charla ${i}`,
      href: `/conversaciones/${i}`,
    }));
    renderInPlatform(<FeedClient items={chats} today="2025-03-10" />);
    expect(screen.getAllByRole('link', { name: /Charla \d/ })).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /más de este día/ })).not.toBeInTheDocument();
  });
});
