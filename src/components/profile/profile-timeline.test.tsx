import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadProfileTimeline } from '@/actions/users/load-profile-timeline';
import { ProfileTimeline, type TimelineItem } from './profile-timeline';

jest.mock('@/actions/users/load-profile-timeline', () => ({ loadProfileTimeline: jest.fn() }));

const items: TimelineItem[] = [
  {
    id: 'a',
    kind: 'articulo',
    day: '2024-03-20',
    title: 'Escribió “Clean code”',
    href: 'https://blog.example.com/clean-code',
  },
  { id: 'b', kind: 'setup', day: '2024-03-02', title: 'Compartió su setup', href: '/setups/s1' },
  { id: 'c', kind: 'alta', day: '2024-01-10', title: 'Se sumó a programaConNosotros' },
];

describe('ProfileTimeline', () => {
  it('groups the items by month, newest first, with their day and kind', () => {
    render(<ProfileTimeline userId="u1" initial={{ items, total: items.length }} />);

    const months = screen.getAllByRole('heading', { level: 2 });
    expect(months.map((heading) => heading.textContent)).toEqual([
      '>marzo de 2024[2]',
      '>enero de 2024[1]',
    ]);
    const march = within(screen.getByRole('region', { name: 'marzo de 2024' }));
    expect(march.getAllByRole('listitem')).toHaveLength(2);
    expect(march.getByText('setup')).toBeInTheDocument();
  });

  it('opens outside links in a new tab and leaves items without a page unlinked', () => {
    render(<ProfileTimeline userId="u1" initial={{ items, total: items.length }} />);

    expect(screen.getByRole('link', { name: /Clean code/ })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: /Compartió su setup/ })).not.toHaveAttribute('target');
    expect(screen.getByText('Se sumó a programaConNosotros').closest('a')).toBeNull();
  });

  describe('loading more as the reader nears the end', () => {
    let trigger = () => {};
    const original = globalThis.IntersectionObserver;
    beforeEach(() => {
      globalThis.IntersectionObserver = class {
        callback: IntersectionObserverCallback;
        constructor(callback: IntersectionObserverCallback) {
          this.callback = callback;
        }
        observe() {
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

    it('shows the first page and asks the server for the next one', async () => {
      jest.mocked(loadProfileTimeline).mockResolvedValue({ items: items.slice(2), total: 3 });
      render(<ProfileTimeline userId="u1" initial={{ items: items.slice(0, 2), total: 3 }} />);

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByText(/cargando más actividad… 2\/3/)).toBeInTheDocument();

      await act(async () => trigger());
      expect(loadProfileTimeline).toHaveBeenCalledWith({ userId: 'u1', offset: 2 });
      expect(screen.getAllByRole('listitem')).toHaveLength(3);
      expect(screen.queryByText(/cargando más actividad/)).not.toBeInTheDocument();
    });

    it('offers a retry when a page fails, and stops if nothing new comes', async () => {
      jest.mocked(loadProfileTimeline).mockRejectedValueOnce(new Error('offline'));
      render(<ProfileTimeline userId="u1" initial={{ items: items.slice(0, 2), total: 3 }} />);

      await act(async () => trigger());
      const retry = screen.getByRole('button', { name: /reintentar/ });

      jest.mocked(loadProfileTimeline).mockResolvedValueOnce({ items: [], total: 3 });
      await userEvent.click(retry);
      expect(screen.queryByText(/cargando más actividad/)).not.toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });
  });
});
