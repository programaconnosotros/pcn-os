import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { BlogPostForm } from '@/components/blog/blog-post-form';
import { PageTitle } from '@/components/ui/page-title';
import { getBlogPostForViewer } from '@/lib/blog';
import { tabTitle } from '@/lib/tab-title';

export const metadata: Metadata = {
  title: tabTitle.vim('blog/editar'),
  robots: { index: false, follow: false },
};

export default async function EditBlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const session = await getCurrentSession();
  if (!session) redirect(`/iniciar-sesion?redirect=/blog/${encodeURIComponent(slug)}/editar`);

  const isAdmin = session.user.role === 'ADMIN';
  const post = await getBlogPostForViewer(slug, { id: session.user.id, isAdmin });
  if (!post) notFound();
  if (!isAdmin && post.authorId !== session.user.id) notFound();

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mx-auto mt-4 w-full max-w-3xl">
        <PageTitle
          path={[
            { label: 'blog', href: '/blog' },
            { label: post.slug, href: `/blog/${post.slug}` },
            { label: 'editar' },
          ]}
          meta={
            isAdmin
              ? 'editando como admin'
              : post.status === 'APPROVED'
                ? 'al guardar volverá a revisión de un admin'
                : 'editando tu artículo'
          }
        />
        <BlogPostForm
          isAdmin={isAdmin}
          post={{
            id: post.id,
            slug: post.slug,
            title: post.title,
            summary: post.summary,
            content: post.content,
            tags: post.tags,
            coverImageUrl: post.coverImageUrl,
            status: post.status,
          }}
        />
      </div>
    </div>
  );
}
