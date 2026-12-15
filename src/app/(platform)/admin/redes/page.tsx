import type { Metadata } from 'next';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { requireAdminPage } from '@/lib/admin';
import { listSocialPosts } from '@/lib/social-posts';
import { tabTitle } from '@/lib/tab-title';
import { SocialPostReview } from './social-post-review';

export const metadata: Metadata = {
  title: tabTitle.sudo('admin/redes'),
  robots: { index: false, follow: false },
};

export const revalidate = 0;

// The social media posts the team prepares (Claude saves them through the MCP server): their
// text and pieces in order, to review and approve them before they go out, and what happened to
// each one after.
export default async function SocialPostsPage() {
  await requireAdminPage();
  const { posts, counts } = await listSocialPosts({}, 300);
  const toReview = counts.DRAFT ?? 0;
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mt-4">
        <StickyHeader>
          <PageTitle
            path={[{ label: 'admin', href: '/admin' }, { label: 'redes' }]}
            meta={`${toReview} para revisar · ${total - toReview} en marcha o publicadas`}
          />
        </StickyHeader>

        <SocialPostReview posts={posts} />
      </div>
    </div>
  );
}
