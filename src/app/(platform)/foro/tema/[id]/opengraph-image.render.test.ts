import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getForumPost } from '@/lib/forum';
import Image from './opengraph-image';

// The thread's share image drawn by the real card (src/lib/og/terminal-card.tsx): only the
// rasterizer is replaced, to read what the card lays out.
jest.mock('next/og', () => ({
  ImageResponse: jest.fn().mockImplementation(function (
    this: { element: ReactElement },
    element: ReactElement,
  ) {
    this.element = element;
  }),
}));
jest.mock('@/lib/forum', () => ({ getForumPost: jest.fn() }));

const draw = async (post: unknown) => {
  jest.mocked(getForumPost).mockResolvedValue(post as never);
  const response = (await Image({ params: Promise.resolve({ id: 'p1' }) })) as unknown as {
    element: ReactElement;
  };
  return renderToStaticMarkup(response.element);
};

describe('/foro/tema/[id] OG image, drawn', () => {
  it('shows "Miembro de la comunidad" complete in the chip of a thread with no author', async () => {
    const html = await draw({
      title: 'Un tema extraído',
      author: null,
      category: { slug: 'general' },
      comments: [{}],
    });
    expect(html).toContain('>Miembro de la comunidad</div>');
    expect(html).not.toContain('Miembro de la comunid…');
    expect(html).toContain('>1 respuesta</div>');
  });

  it('still trims a long author name, like every other chip', async () => {
    const html = await draw({
      title: 'Un tema',
      author: { name: 'Maximiliano Fernández Rodríguez' },
      category: { slug: 'general' },
      comments: [],
    });
    expect(html).toContain('>@Maximiliano Fernánde…</div>');
  });
});
