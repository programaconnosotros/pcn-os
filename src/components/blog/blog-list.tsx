'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, PenLine } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { SearchBar } from '@/components/ui/search-bar';
import { Highlight, SearchHighlight } from '@/components/ui/search-highlight';
import type { PublishedBlogListItem } from '@/lib/blog';
import { normalize } from '@/lib/search-highlight';
import { cn } from '@/lib/utils';

const formatDate = (date: Date) =>
  new Date(date).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

const chipClassName = (active: boolean) =>
  cn(
    'flex h-7 shrink-0 items-center rounded-sm border px-2.5 font-mono text-[11px] transition-colors',
    active
      ? 'border-pcnGreen-600 bg-pcnGreen-100 text-pcnGreen'
      : 'border-pcnGreen-200 text-muted-foreground hover:border-pcnGreen-400 hover:text-foreground',
  );

export function BlogList({ posts }: { posts: PublishedBlogListItem[] }) {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [posts]);

  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    return posts.filter((post) => {
      if (activeTag && !post.tags.includes(activeTag)) return false;
      if (!needle) return true;
      return normalize(
        [post.title, post.summary, post.author.name, post.tags.join(' ')].join(' '),
      ).includes(needle);
    });
  }, [posts, query, activeTag]);

  if (posts.length === 0) {
    return (
      <EmptyState
        command="ls ~/blog"
        title="Todavía no hay artículos publicados"
        description="Animate a escribir el primero para la comunidad. Los artículos pasan por aprobación de un admin antes de salir publicados."
        action={
          <Button asChild variant="pcn" size="sm">
            <Link href="/blog/nuevo">
              <PenLine className="mr-1.5 size-3.5" />
              escribirArticulo();
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="mb-14 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBar
          searchQuery={query}
          setSearchQuery={setQuery}
          placeholder="título, resumen, autor o etiqueta"
          label="Buscar artículos"
          className="md:max-w-sm"
        />
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={activeTag === null}
              onClick={() => setActiveTag(null)}
              className={chipClassName(activeTag === null)}
            >
              todo
            </button>
            {tags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                aria-pressed={activeTag === tag}
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={chipClassName(activeTag === tag)}
              >
                #{tag}
                <span className="ml-1 opacity-60">{count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          command="grep ~/blog"
          title="No encontramos artículos con ese filtro"
          description="Probá con otra búsqueda o quitá la etiqueta."
        />
      ) : (
        <SearchHighlight query={query}>
          <RuledGrid className="grid-cols-1 md:grid-cols-2">
            {visible.map((post) => (
              <article
                key={post.id}
                className={cn(
                  ruledCellClassName,
                  'flex group flex-col justify-between gap-3 p-4 transition-colors hover:bg-pcnGreen/[0.03]',
                )}
              >
                <div className="flex flex-col gap-2">
                  {post.coverImageUrl && (
                    <Link
                      href={`/blog/${post.slug}`}
                      className="block overflow-hidden border border-pcnGreen-200 bg-black/40"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </Link>
                  )}

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{formatDate(post.publishedAt ?? post.createdAt)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {post.readingMinutes} min
                    </span>
                  </div>

                  <h2 className="text-lg leading-snug font-semibold text-foreground">
                    <Link href={`/blog/${post.slug}`} className="hover:text-pcnGreen">
                      <Highlight text={post.title} />
                    </Link>
                  </h2>

                  <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    <Highlight text={post.summary} />
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 border-t border-dashed border-pcnGreen-200 pt-3">
                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setActiveTag(tag)}
                          className="rounded-sm border border-pcnGreen-200 px-1.5 py-0.5 font-mono text-[10px] text-pcnGreen-600 transition-colors hover:border-pcnGreen-500 hover:text-pcnGreen"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <Link
                      href={`/perfil/${post.author.id}`}
                      className="truncate text-pcnGreen hover:underline"
                    >
                      @{post.author.name}
                    </Link>
                    <Link
                      href={`/blog/${post.slug}`}
                      className="shrink-0 text-muted-foreground transition-colors hover:text-pcnGreen"
                    >
                      leer →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </RuledGrid>
        </SearchHighlight>
      )}
    </div>
  );
}
