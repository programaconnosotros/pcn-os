import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { BlogPostForm } from '@/components/blog/blog-post-form';
import { PageTitle } from '@/components/ui/page-title';
import { tabTitle } from '@/lib/tab-title';

export const metadata: Metadata = {
  title: tabTitle.touch('blog/nuevo'),
  description: 'Escribí un artículo para el blog de programaConNosotros.',
};

export default async function NewBlogPostPage() {
  const session = await getCurrentSession();
  if (!session) redirect('/iniciar-sesion?redirect=/blog/nuevo');

  const isAdmin = session.user.role === 'ADMIN';

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mx-auto mt-4 w-full max-w-3xl">
        <PageTitle
          path={[{ label: 'blog', href: '/blog' }, { label: 'nuevo' }]}
          meta={
            isAdmin
              ? 'se publica directo en /blog'
              : 'requiere aprobación de un admin antes de publicarse'
          }
        />
        <BlogPostForm isAdmin={isAdmin} />
      </div>
    </div>
  );
}
