import { render, screen } from '@testing-library/react';
import type { FeedItem } from '@/lib/feed';
import { FeedNewsRow } from './feed-news-row';

jest.mock('./hide-feed-item-button', () => ({
  HideFeedItemButton: () => <button type="button">ocultar</button>,
}));

const item: FeedItem = {
  id: 'noticia-n1',
  kind: 'noticia',
  day: '2026-12-10',
  sortKey: '2026-12-10T12:00:00.000Z',
  title: 'Salió Node 26',
  markdown: 'Con **novedades**:\n\n- una\n- [otra](https://nodejs.org/otra)\n\n1. primero',
  href: '/feed#noticia-n1',
  meta: 'Blog de Node.js',
  url: 'https://nodejs.org/en/blog',
};

describe('FeedNewsRow', () => {
  it('renders the markdown body, with its lists and links, and the source', () => {
    render(<FeedNewsRow item={item} kind={{ tag: 'noticia', className: '' }} canHide={false} />);
    expect(screen.getByRole('heading', { name: 'Salió Node 26' })).toBeInTheDocument();
    expect(screen.getByText('novedades').tagName).toBe('STRONG');
    expect(screen.getAllByRole('list')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'otra' })).toHaveAttribute(
      'href',
      'https://nodejs.org/otra',
    );
    expect(screen.getByRole('link', { name: /fuente: nodejs\.org/ })).toHaveAttribute(
      'href',
      'https://nodejs.org/en/blog',
    );
    expect(screen.getByText('Blog de Node.js')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ocultar' })).not.toBeInTheDocument();
  });

  it('lets admins hide it', () => {
    render(<FeedNewsRow item={item} kind={{ tag: 'noticia', className: '' }} canHide />);
    expect(screen.getByRole('button', { name: 'ocultar' })).toBeInTheDocument();
  });
});
