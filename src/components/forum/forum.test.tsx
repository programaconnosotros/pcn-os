import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import {
  createForumComment,
  deleteForumComment,
  toggleForumCommentLike,
} from '@/actions/forum/engagement';
import {
  createForumPost,
  deleteForumPost,
  moderateForumPost,
  updateForumPost,
} from '@/actions/forum/posts';
import type { ForumPostSummary } from '@/lib/forum';
import type { ForumCommentNode } from '@/lib/forum-utils';
import { FAMOUS_FORUMS, FamousForums } from './famous-forums';
import { ForumComments } from './forum-comments';
import { ForumExtractedNotice } from './forum-extracted-notice';
import { ForumPostForm } from './forum-post-form';
import { ForumPostList } from './forum-post-list';
import { ForumThreadActions } from './forum-thread-actions';

const push = jest.fn();
const refresh = jest.fn();
const back = jest.fn();
jest.mock('@/actions/moderation/content-reports', () => ({
  reportContent: jest.fn(),
  reviewReports: jest.fn(),
}));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh, back }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/actions/forum/posts', () => ({
  createForumPost: jest.fn(async () => ({ id: 'new' })),
  updateForumPost: jest.fn(),
  deleteForumPost: jest.fn(),
  moderateForumPost: jest.fn(),
}));
jest.mock('@/actions/advice/like-advice', () => ({ toggleLike: jest.fn() }));
jest.mock('@/data/temas-foro-extraidos', () => ({
  findExtractedTema: (id: string) =>
    id === 'auto-00abc12'
      ? {
          conversation: {
            date: '2026-12-02',
            title: 'Prompts con palabras clave',
            hash: '00abc12',
            href: '/conversaciones?c=00abc12',
          },
        }
      : undefined,
}));
jest.mock('@/actions/forum/engagement', () => ({
  createForumComment: jest.fn(async () => ({ id: 'c' })),
  deleteForumComment: jest.fn(),
  toggleForumCommentLike: jest.fn(),
}));

const author = { id: 'u1', name: 'Ana', image: null };
const summary = (overrides: Partial<ForumPostSummary>): ForumPostSummary => ({
  id: 'p1',
  title: 'Monorepos con pnpm',
  isPinned: false,
  isLocked: false,
  extractedId: null,
  createdAt: new Date(),
  activeAt: new Date(),
  author,
  category: { slug: 'ayuda', name: 'Ayuda técnica' },
  _count: { comments: 3, likes: 2 },
  ...overrides,
});

describe('ForumPostList', () => {
  it('lists threads with their category, author, counts and flags', () => {
    render(
      <ForumPostList
        posts={[summary({ isPinned: true }), summary({ id: 'p2', isLocked: true })]}
      />,
    );
    const [first, second] = screen.getAllByRole('listitem');
    expect(within(first).getByRole('link')).toHaveAttribute('href', '/foro/tema/p1');
    expect(first).toHaveTextContent('#ayuda por @Ana');
    expect(within(first).getByLabelText('Fijado')).toBeInTheDocument();
    expect(within(first).getByText(/respuestas/).parentElement).toHaveTextContent('3');
    expect(within(second).getByLabelText('Cerrado')).toBeInTheDocument();
  });

  it('hides the category inside one and invites to open the first thread when empty', () => {
    const { rerender } = render(<ForumPostList posts={[summary({})]} showCategory={false} />);
    expect(screen.queryByText(/#ayuda/)).not.toBeInTheDocument();
    rerender(<ForumPostList posts={[]} />);
    expect(screen.getByText('Todavía no hay temas')).toBeInTheDocument();
  });

  it('tags the auto-extracted threads next to their title, and only those', () => {
    render(
      <ForumPostList
        posts={[summary({ extractedId: 'auto-00abc12' }), summary({ id: 'p2', title: 'A mano' })]}
      />,
    );
    const [extracted, written] = screen.getAllByRole('listitem');
    expect(within(extracted).getByText('Monorepos con pnpm').parentElement).toHaveTextContent(
      'Monorepos con pnpmauto-extraído',
    );
    // The row is already a link: the tag adds none.
    expect(within(extracted).getAllByRole('link')).toHaveLength(1);
    expect(within(written).queryByText('auto-extraído')).not.toBeInTheDocument();
  });

  it('credits a thread with no author to a community member, in plain text', () => {
    render(<ForumPostList posts={[summary({ author: null, extractedId: 'auto-00abc12' })]} />);
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('por Miembro de la comunidad');
    expect(row).not.toHaveTextContent('@');
    expect(within(row).getAllByRole('link')).toHaveLength(1);
  });

  it('shows the author with an @ when the thread has one', () => {
    render(<ForumPostList posts={[summary({})]} />);
    expect(screen.getByRole('listitem')).toHaveTextContent(`por @${author.name}`);
  });
});

describe('ForumExtractedNotice', () => {
  it('says the thread was auto-extracted and links to its conversation', () => {
    const { container } = render(<ForumExtractedNotice extractedId="auto-00abc12" author="Ana" />);
    // The tag and the sentence are apart by a gap, not by a space.
    expect(container).toHaveTextContent(
      /^auto-extraído ?de una conversación #00abc12\. Ana no lo publicó manualmente\.$/,
    );
    const link = screen.getByRole('link', { name: 'una conversación #00abc12' });
    expect(link).toHaveAttribute('href', '/conversaciones?c=00abc12');
    expect(link).toHaveAttribute('title', 'Prompts con palabras clave');
  });

  it('names a community member when the thread has no author', () => {
    const { container } = render(
      <ForumExtractedNotice extractedId="auto-00abc12" author="Miembro de la comunidad" />,
    );
    expect(container).toHaveTextContent('Miembro de la comunidad no lo publicó manualmente.');
  });

  it('keeps only the tag when the conversation can no longer be found', () => {
    const { container } = render(<ForumExtractedNotice extractedId="auto-fffffff" author="Ana" />);
    expect(container).toHaveTextContent(/^auto-extraído$/);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('FamousForums', () => {
  it('links every forum in a new tab', () => {
    render(<FamousForums />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(FAMOUS_FORUMS.length);
    expect(screen.getByRole('link', { name: /Stack Overflow/ })).toHaveAttribute(
      'target',
      '_blank',
    );
  });
});

describe('ForumPostForm', () => {
  const categories = [
    { id: 'cat-1', name: 'General' },
    { id: 'cat-2', name: 'Ayuda técnica' },
  ];

  it('publishes a thread and opens it, with a markdown preview', async () => {
    const user = userEvent.setup();
    render(<ForumPostForm categories={categories} defaultCategoryId="cat-2" />);

    await user.type(screen.getByPlaceholderText('¿Qué querés charlar?'), 'Mi primer tema');
    await user.type(
      screen.getByRole('textbox', { name: 'Contenido' }),
      'Hola **comunidad**, ¿cómo andan?',
    );
    await user.click(screen.getByRole('tab', { name: /vista-previa/ }));
    expect(screen.getByText('comunidad', { selector: 'strong' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'publicarTema();' }));
    await waitFor(() =>
      expect(createForumPost).toHaveBeenCalledWith({
        title: 'Mi primer tema',
        categoryId: 'cat-2',
        content: 'Hola **comunidad**, ¿cómo andan?',
      }),
    );
    expect(push).toHaveBeenCalledWith('/foro/tema/new');
  });

  it('validates before publishing', async () => {
    const user = userEvent.setup();
    render(<ForumPostForm categories={categories} />);
    await user.click(screen.getByRole('button', { name: 'publicarTema();' }));
    expect(await screen.findByText(/al menos 5 caracteres/)).toBeInTheDocument();
    expect(screen.getByText('Elegí una categoría')).toBeInTheDocument();
    expect(createForumPost).not.toHaveBeenCalled();
  });

  it('saves an edit and reports failures', async () => {
    const user = userEvent.setup();
    const post = {
      id: 'p1',
      title: 'Título viejo',
      categoryId: 'cat-1',
      content: 'Contenido de más de veinte caracteres',
    };
    render(<ForumPostForm categories={categories} post={post} />);

    jest.mocked(updateForumPost).mockRejectedValueOnce(new Error('x'));
    await user.click(screen.getByRole('button', { name: 'guardarCambios();' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'guardarCambios();' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/foro/tema/p1'));
    expect(updateForumPost).toHaveBeenLastCalledWith('p1', {
      title: 'Título viejo',
      categoryId: 'cat-1',
      content: 'Contenido de más de veinte caracteres',
    });
  });
});

describe('ForumThreadActions', () => {
  it('lets the author edit and delete after confirming', async () => {
    const user = userEvent.setup();
    render(
      <ForumThreadActions postId="p1" canEdit isAdmin={false} isPinned={false} isLocked={false} />,
    );

    expect(screen.getByRole('link', { name: /editar/ })).toHaveAttribute(
      'href',
      '/foro/tema/p1/editar',
    );
    expect(screen.queryByRole('button', { name: /fijar/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /eliminar/ }));
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/foro'));
    expect(deleteForumPost).toHaveBeenCalledWith('p1');
  });

  it('lets admins pin and lock', async () => {
    const user = userEvent.setup();
    render(<ForumThreadActions postId="p1" canEdit={false} isAdmin isPinned isLocked={false} />);
    await user.click(screen.getByRole('button', { name: /desfijar/ }));
    expect(moderateForumPost).toHaveBeenCalledWith('p1', { isPinned: false });
    await user.click(screen.getByRole('button', { name: /cerrar/ }));
    await waitFor(() => expect(moderateForumPost).toHaveBeenCalledWith('p1', { isLocked: true }));
  });
});

describe('ForumComments', () => {
  const viewerSession = { user: { id: 'u1', name: 'Ana' } } as never;
  const node = (id: string, authorId: string, replies: ForumCommentNode[] = []) =>
    ({
      id,
      content: `respuesta ${id}`,
      authorId,
      postId: 'p1',
      parentCommentId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      author: { id: authorId, name: `@${authorId}`, image: null },
      likes: [{ userId: 'u3' }],
      replies,
    }) as ForumCommentNode;

  it('shows nested replies and answers the thread or a comment', async () => {
    const user = userEvent.setup();
    render(
      <ForumComments
        postId="p1"
        comments={[node('c1', 'u2', [node('c2', 'u1')])]}
        total={2}
        viewer={{ id: 'u1', isAdmin: false }}
        session={viewerSession}
        isLocked={false}
      />,
    );

    expect(screen.getByText('2 respuestas', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('respuesta c2')).toBeInTheDocument();
    // Only the viewer's own comment can be deleted
    expect(screen.getAllByRole('button', { name: /borrar/ })).toHaveLength(1);

    await user.type(screen.getByRole('textbox', { name: 'Tu respuesta' }), 'Gracias!');
    await user.click(screen.getAllByRole('button', { name: 'responder();' }).at(-1)!);
    await waitFor(() =>
      expect(createForumComment).toHaveBeenCalledWith('p1', {
        content: 'Gracias!',
        parentCommentId: null,
      }),
    );
    expect(refresh).toHaveBeenCalled();

    await user.click(screen.getAllByRole('button', { name: /^responder$/ })[0]);
    await user.type(screen.getByRole('textbox', { name: 'Tu respuesta al comentario' }), 'Sí');
    await user.click(screen.getAllByRole('button', { name: 'responder();' })[0]);
    await waitFor(() =>
      expect(createForumComment).toHaveBeenLastCalledWith('p1', {
        content: 'Sí',
        parentCommentId: 'c1',
      }),
    );

    await user.click(screen.getByRole('button', { name: /borrar/ }));
    await waitFor(() => expect(deleteForumComment).toHaveBeenCalledWith('c2'));
  });

  it('likes a reply and links each one by its anchor', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ForumComments
        postId="p1"
        comments={[node('c1', 'u2')]}
        total={1}
        viewer={{ id: 'u1', isAdmin: false }}
        session={viewerSession}
        isLocked={false}
      />,
    );

    expect(container.querySelector('#comentario-c1')).toHaveTextContent('respuesta c1');
    const like = screen.getByRole('button', { name: /Me gusta/ });
    expect(like).toHaveTextContent('1');
    await user.click(like);
    await waitFor(() => expect(toggleForumCommentLike).toHaveBeenCalledWith('c1'));
  });

  it('closes replies on locked threads and asks visitors to sign in', () => {
    const { rerender } = render(
      <ForumComments
        postId="p1"
        comments={[node('c1', 'u2')]}
        total={1}
        viewer={{ id: 'u1', isAdmin: false }}
        session={viewerSession}
        isLocked
      />,
    );
    expect(screen.getByText(/está cerrado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^responder$/ })).not.toBeInTheDocument();

    rerender(
      <ForumComments
        postId="p1"
        comments={[]}
        total={0}
        viewer={null}
        session={null}
        isLocked={false}
      />,
    );
    expect(screen.getByRole('link', { name: 'Iniciá sesión' })).toHaveAttribute(
      'href',
      '/iniciar-sesion?redirect=/foro/tema/p1',
    );
  });
});
