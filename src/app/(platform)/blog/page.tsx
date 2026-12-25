import type { Metadata } from 'next';
import Link from 'next/link';
import { FileText, PenLine, ShieldCheck } from 'lucide-react';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { BlogList } from '@/components/blog/blog-list';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { countPendingBlogPosts, listPublishedBlogPosts } from '@/lib/blog';
import { tabTitle } from '@/lib/tab-title';

export const metadata: Metadata = {
  title: tabTitle.ls('blog'),
  description:
    'Artículos técnicos, experiencias y guías escritos por la comunidad de programaConNosotros.',
  openGraph: {
    title: 'Blog de programaConNosotros',
    description:
      'Artículos técnicos, experiencias y guías escritos por la comunidad de programaConNosotros.',
    type: 'website',
    siteName: 'programaConNosotros',
  },
};

export default async function BlogPage() {
  const session = await getCurrentSession();
  const isAdmin = session?.user.role === 'ADMIN';
  const [posts, pendingCount] = await Promise.all([
    listPublishedBlogPosts(),
    isAdmin ? countPendingBlogPosts() : Promise.resolve(0),
  ]);

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mx-auto mt-4 w-full max-w-6xl">
        <StickyHeader>
          <PageTitle
            path="blog"
            meta={`${posts.length} ${posts.length === 1 ? 'artículo publicado' : 'artículos publicados'}`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                {session && (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/blog/mis-articulos">
                      <FileText className="mr-1.5 size-3.5" />
                      misArticulos();
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/admin/blog">
                      <ShieldCheck className="mr-1.5 size-3.5" />
                      revisar ({pendingCount})
                    </Link>
                  </Button>
                )}
                <Button asChild variant="pcn" size="sm">
                  <Link href="/blog/nuevo">
                    <PenLine className="mr-1.5 size-3.5" />
                    escribirArticulo();
                  </Link>
                </Button>
              </div>
            }
          />
        </StickyHeader>

        <BlogList posts={posts} />
      </div>
    </div>
  );
}
