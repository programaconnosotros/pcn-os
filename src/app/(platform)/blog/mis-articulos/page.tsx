import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowUpRight, Clock, Pencil, PenLine } from 'lucide-react';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { BlogDeleteButton } from '@/components/blog/blog-delete-button';
import { BlogStatusTag } from '@/components/blog/blog-status-tag';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { StickyHeader } from '@/components/ui/sticky-header';
import { formatBlogDate, listMyBlogPosts } from '@/lib/blog';
import { tabTitle } from '@/lib/tab-title';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: tabTitle.ls('blog/mis-articulos'),
  robots: { index: false, follow: false },
};

export default async function MyBlogPostsPage() {
  const session = await getCurrentSession();
  if (!session) redirect('/iniciar-sesion?redirect=/blog/mis-articulos');

  const posts = await listMyBlogPosts(session.user.id);
  const pending = posts.filter((post) => post.status === 'PENDING').length;

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mx-auto mt-4 w-full max-w-5xl">
        <StickyHeader>
          <PageTitle
            path={[{ label: 'blog', href: '/blog' }, { label: 'mis-articulos' }]}
            meta={`${posts.length} ${posts.length === 1 ? 'artículo' : 'artículos'}${pending > 0 ? ` · ${pending} pendiente${pending === 1 ? '' : 's'}` : ''}`}
            action={
              <Button asChild variant="pcn" size="sm">
                <Link href="/blog/nuevo">
                  <PenLine className="mr-1.5 size-3.5" />
                  escribirArticulo();
                </Link>
              </Button>
            }
          />
        </StickyHeader>

        {posts.length === 0 ? (
          <EmptyState
            command="ls ~/blog/mis-articulos"
            title="Todavía no enviaste artículos"
            description="Compartí lo que aprendiste o una experiencia con la comunidad. Un admin lo revisa antes de publicarlo."
            action={
              <Button asChild variant="pcn" size="sm">
                <Link href="/blog/nuevo">
                  <PenLine className="mr-1.5 size-3.5" />
                  escribir el primero
                </Link>
              </Button>
            }
          />
        ) : (
          <RuledGrid className="mb-14 grid-cols-1">
            {posts.map((post) => (
              <article
                key={post.id}
                className={cn(ruledCellClassName, 'flex flex-col gap-3 p-4 sm:flex-row')}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
                    <BlogStatusTag status={post.status} />
                    <Link
                      href={`/blog/${post.slug}`}
                      className="flex min-w-0 items-center gap-1 font-semibold hover:text-pcnGreen"
                    >
                      <span className="truncate">{post.title}</span>
                      <ArrowUpRight className="size-3.5 shrink-0" />
                    </Link>
                  </div>

                  <p className="line-clamp-2 text-xs text-muted-foreground">{post.summary}</p>

                  {post.status === 'REJECTED' && post.reviewNote && (
                    <p className="border-l-2 border-amber-400/60 pl-2 font-mono text-[11px] text-amber-200/90">
                      comentario del admin: {post.reviewNote}
                    </p>
                  )}

                  {post.status === 'PENDING' && (
                    <p className="font-mono text-[11px] text-amber-300/90">
                      Esperando revisión de un admin para salir publicado en /blog.
                    </p>
                  )}

                  <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground/80">
                    <span>
                      {post.status === 'APPROVED' && post.publishedAt
                        ? `publicado el ${formatBlogDate(post.publishedAt)}`
                        : `actualizado el ${formatBlogDate(post.updatedAt)}`}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {post.readingMinutes} min
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-start gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/blog/${post.slug}/editar`}>
                      <Pencil className="mr-1.5 size-3.5" />
                      editar
                    </Link>
                  </Button>
                  <BlogDeleteButton id={post.id} title={post.title} />
                </div>
              </article>
            ))}
          </RuledGrid>
        )}
      </div>
    </div>
  );
}
