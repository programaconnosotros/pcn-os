import type { Metadata } from 'next';
import { BlogReviewQueue } from '@/components/blog/blog-review-queue';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { requireAdminPage } from '@/lib/admin';
import { listBlogPostsForReview } from '@/lib/blog';
import { tabTitle } from '@/lib/tab-title';

export const metadata: Metadata = {
  title: tabTitle.sudo('admin/blog'),
  robots: { index: false, follow: false },
};

export const revalidate = 0;

// Cola de moderación del blog comunitario: revisa artículos enviados por miembros antes de
// publicarlos y permite generar borradores en /admin/redes para difundirlos.
export default async function AdminBlogReviewPage() {
  await requireAdminPage();
  const posts = await listBlogPostsForReview();
  const pending = posts.filter((post) => post.status === 'PENDING').length;

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mt-4">
        <StickyHeader>
          <PageTitle
            path={[{ label: 'admin', href: '/admin' }, { label: 'blog' }]}
            meta={`${pending} para revisar · ${posts.length - pending} revisados`}
          />
        </StickyHeader>

        <BlogReviewQueue posts={posts} />
      </div>
    </div>
  );
}
