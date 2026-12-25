import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock, Pencil, ShieldCheck } from 'lucide-react';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { BlogDeleteButton } from '@/components/blog/blog-delete-button';
import { BlogShareBar } from '@/components/blog/blog-share-bar';
import { BlogStatusTag } from '@/components/blog/blog-status-tag';
import { JsonLd } from '@/components/seo/json-ld';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { formatBlogDate, getBlogPostForViewer } from '@/lib/blog';
import { Markdown } from '@/lib/markdown';
import { MISSING_TAB_TITLE, tabTitle } from '@/lib/tab-title';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://programaconnosotros.com';

async function loadPost(slug: string) {
  const session = await getCurrentSession();
  const viewer = session ? { id: session.user.id, isAdmin: session.user.role === 'ADMIN' } : null;
  const post = await getBlogPostForViewer(slug, viewer);
  return { session, post };
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const { post } = await loadPost(slug);
  if (!post) return { title: { absolute: MISSING_TAB_TITLE } };

  const canonical = `${SITE_URL}/blog/${post.slug}`;
  return {
    title: tabTitle.cat('blog', post.slug),
    description: post.summary,
    robots: post.status === 'APPROVED' ? undefined : { index: false, follow: false },
    openGraph: {
      title: post.title,
      description: post.summary,
      url: canonical,
      type: 'article',
      siteName: 'programaConNosotros',
      ...(post.publishedAt && { publishedTime: post.publishedAt.toISOString() }),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [post.author.name],
      ...(post.coverImageUrl && { images: [{ url: post.coverImageUrl, alt: post.title }] }),
    },
    twitter: {
      card: post.coverImageUrl ? 'summary_large_image' : 'summary',
      title: post.title,
      description: post.summary,
      ...(post.coverImageUrl && { images: [post.coverImageUrl] }),
    },
  };
}

export default async function BlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const { session, post } = await loadPost(slug);
  if (!post) notFound();

  const isAdmin = session?.user.role === 'ADMIN';
  const canEdit = !!session && (isAdmin || session.user.id === post.authorId);
  const articleUrl = `${SITE_URL}/blog/${post.slug}`;
  const displayDate = post.publishedAt ?? post.createdAt;

  const jsonLd =
    post.status === 'APPROVED'
      ? {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.summary,
          url: articleUrl,
          datePublished: (post.publishedAt ?? post.createdAt).toISOString(),
          dateModified: post.updatedAt.toISOString(),
          ...(post.coverImageUrl && { image: post.coverImageUrl }),
          keywords: post.tags.join(', '),
          author: {
            '@type': 'Person',
            name: post.author.name,
            url: `${SITE_URL}/perfil/${post.author.id}`,
          },
          publisher: {
            '@type': 'Organization',
            name: 'programaConNosotros',
            url: SITE_URL,
          },
        }
      : null;

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      {jsonLd && <JsonLd data={jsonLd} />}
      <div className="mx-auto mt-4 w-full max-w-4xl">
        <StickyHeader>
          <PageTitle
            path={[{ label: 'blog', href: '/blog' }, { label: post.slug }]}
            meta={`${post.readingMinutes} min de lectura`}
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href="/blog">
                  <ArrowLeft className="mr-1.5 size-3.5" />
                  volver
                </Link>
              </Button>
            }
          />
        </StickyHeader>

        {post.status !== 'APPROVED' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-amber-400/50 bg-amber-400/[0.06] p-3 font-mono text-xs text-amber-200">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <BlogStatusTag status={post.status} />
                <span>
                  {post.status === 'PENDING'
                    ? 'Este artículo está pendiente de aprobación. Solo lo ves vos y los admins.'
                    : 'Este artículo fue rechazado y no es visible al público.'}
                </span>
              </div>
              {post.reviewNote && (
                <p className="text-[11px] text-amber-100/90">comentario: {post.reviewNote}</p>
              )}
            </div>
            {isAdmin && (
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/blog">
                  <ShieldCheck className="mr-1.5 size-3.5" />
                  ir a /admin/blog
                </Link>
              </Button>
            )}
          </div>
        )}

        <article className="mb-14 border border-pcnGreen-200">
          {post.coverImageUrl && (
            <div className="border-b border-pcnGreen-200 bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.coverImageUrl}
                alt={post.title}
                className="max-h-96 w-full object-cover"
              />
            </div>
          )}

          <header className="flex flex-col gap-3 border-b border-dashed border-pcnGreen-200 p-5 sm:p-6">
            <h1 className="text-2xl leading-tight font-bold text-foreground sm:text-3xl">
              {post.title}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {post.summary}
            </p>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <Link href={`/perfil/${post.author.id}`} className="text-pcnGreen hover:underline">
                @{post.author.name}
              </Link>
              <span>·</span>
              <time dateTime={displayDate.toISOString()}>{formatBlogDate(displayDate)}</time>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                {post.readingMinutes} min de lectura
              </span>
            </div>
            {post.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-sm border border-pcnGreen-200 px-2 py-0.5 font-mono text-[10px] text-pcnGreen-600"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </header>

          <div className="p-5 sm:p-6">
            <Markdown
              content={post.content}
              className="flex flex-col gap-4 text-[15px] leading-relaxed text-foreground/90"
            />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-pcnGreen-200 px-5 py-3 sm:px-6">
            {post.status === 'APPROVED' ? (
              <BlogShareBar title={post.title} url={articleUrl} />
            ) : (
              <span className="font-mono text-xs text-muted-foreground">
                Los botones para compartir se habilitan cuando el artículo se publica.
              </span>
            )}
            {canEdit && (
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/blog/${post.slug}/editar`}>
                    <Pencil className="mr-1.5 size-3.5" />
                    editar
                  </Link>
                </Button>
                <BlogDeleteButton id={post.id} title={post.title} redirectTo="/blog" />
              </div>
            )}
          </footer>
        </article>
      </div>
    </div>
  );
}
