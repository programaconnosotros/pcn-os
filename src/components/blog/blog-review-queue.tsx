'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Check, Clock, Eye, Pencil, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  approveBlogPost,
  createSocialDraftFromBlogPost,
  rejectBlogPost,
} from '@/actions/blog/review-blog-posts';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { SearchBar } from '@/components/ui/search-bar';
import { Highlight, SearchHighlight } from '@/components/ui/search-highlight';
import { Textarea } from '@/components/ui/textarea';
import type { ReviewBlogPost } from '@/lib/blog';
import { Markdown } from '@/lib/markdown';
import { actionErrorMessage } from '@/lib/rate-limit-messages';
import { normalize } from '@/lib/search-highlight';
import { cn } from '@/lib/utils';
import type { BlogSocialChannel } from '@/schemas/blog-schema';
import { BlogStatusTag, type BlogStatusValue } from './blog-status-tag';

const STATUSES: { value: BlogStatusValue; flag: string }[] = [
  { value: 'PENDING', flag: '--pendientes' },
  { value: 'APPROVED', flag: '--publicados' },
  { value: 'REJECTED', flag: '--rechazados' },
];

const formatDate = (date: Date) =>
  new Date(date).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

const flagClassName = (active: boolean) =>
  cn(
    'flex h-8 shrink-0 items-center gap-1.5 rounded-sm border px-3 font-mono text-xs transition-colors',
    active
      ? 'border-pcnGreen-600 bg-pcnGreen-100 text-pcnGreen'
      : 'border-pcnGreen-200 text-muted-foreground hover:border-pcnGreen-400 hover:text-foreground',
  );

/**
 * Cola de revisión de artículos del blog para admins (/admin/blog): aprueba, rechaza con
 * feedback opcional, previsualiza el markdown completo y genera borradores en /admin/redes.
 */
export function BlogReviewQueue({ posts }: { posts: ReviewBlogPost[] }) {
  const router = useRouter();
  const [status, setStatus] = useState<BlogStatusValue>('PENDING');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ReviewBlogPost | null>(null);
  const [rejecting, setRejecting] = useState<ReviewBlogPost | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    return posts.filter(
      (post) =>
        post.status === status &&
        (!needle ||
          normalize(
            [post.title, post.summary, post.author.name, post.tags.join(' ')].join(' '),
          ).includes(needle)),
    );
  }, [posts, status, query]);

  const countOf = (value: BlogStatusValue) => posts.filter((post) => post.status === value).length;

  const handleApprove = async (post: ReviewBlogPost) => {
    setBusyId(post.id);
    try {
      const result = await approveBlogPost(post.id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success('Artículo aprobado y publicado en /blog');
      setPreview(null);
      router.refresh();
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo aprobar el artículo'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejecting) return;
    setBusyId(rejecting.id);
    try {
      const result = await rejectBlogPost(rejecting.id, rejectNote);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        rejecting.status === 'APPROVED' ? 'Artículo despublicado' : 'Artículo rechazado',
      );
      setRejecting(null);
      setRejectNote('');
      setPreview(null);
      router.refresh();
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo rechazar el artículo'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSocialDraft = async (post: ReviewBlogPost, channel: BlogSocialChannel) => {
    setBusyId(post.id);
    try {
      const result = await createSocialDraftFromBlogPost(post.id, channel);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success('Borrador creado en /admin/redes');
      router.push('/admin/redes');
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo crear el borrador para redes'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mb-14">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {STATUSES.map(({ value, flag }) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
            className={flagClassName(status === value)}
          >
            {flag}
            <span className="text-[10px] tabular-nums opacity-60">{countOf(value)}</span>
          </button>
        ))}
        <SearchBar
          searchQuery={query}
          setSearchQuery={setQuery}
          placeholder="título, autor o etiqueta"
          label="Buscar artículos para revisar"
          className="md:ml-auto md:max-w-xs"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          command="ls ~/admin/blog"
          title={status === 'PENDING' ? 'No hay artículos para revisar' : 'No hay artículos acá'}
          description={status === 'PENDING' ? 'La cola está al día.' : undefined}
        />
      ) : (
        <SearchHighlight query={query}>
          <RuledGrid className="grid-cols-1">
            {visible.map((post) => (
              <article
                key={post.id}
                className={cn(ruledCellClassName, 'flex flex-col gap-3 p-4 lg:flex-row')}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
                    <BlogStatusTag status={post.status} />
                    <Link
                      href={`/blog/${post.slug}`}
                      className="flex min-w-0 items-center gap-1 font-semibold hover:text-pcnGreen"
                    >
                      <span className="truncate">
                        <Highlight text={post.title} />
                      </span>
                      <ArrowUpRight className="size-3.5 shrink-0" />
                    </Link>
                  </div>

                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    <Highlight text={post.summary} />
                  </p>

                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-sm border border-pcnGreen-200 px-1.5 py-0.5 font-mono text-[10px] text-pcnGreen-600"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {post.reviewNote && (
                    <p className="border-l-2 border-amber-400/60 pl-2 font-mono text-[11px] text-amber-200/90">
                      nota: {post.reviewNote}
                    </p>
                  )}

                  <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground/80">
                    <span>
                      por <Highlight text={post.author.name} />
                    </span>
                    <span>·</span>
                    <span>{formatDate(post.createdAt)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {post.readingMinutes} min
                    </span>
                    {post.reviewedBy && (
                      <>
                        <span>·</span>
                        <span>
                          revisó {post.reviewedBy.name}
                          {post.reviewedAt ? ` el ${formatDate(post.reviewedAt)}` : ''}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-start gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPreview(post)}
                  >
                    <Eye className="mr-1.5 size-3.5" />
                    leer
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/blog/${post.slug}/editar`}>
                      <Pencil className="mr-1.5 size-3.5" />
                      editar
                    </Link>
                  </Button>
                  {post.status === 'APPROVED' && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === post.id}
                        >
                          <Share2 className="mr-1.5 size-3.5" />
                          redes
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleCreateSocialDraft(post, 'LINKEDIN')}>
                          Borrador para LinkedIn
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleCreateSocialDraft(post, 'INSTAGRAM_POST')}
                        >
                          Borrador para Instagram
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  {post.status !== 'APPROVED' && (
                    <Button
                      type="button"
                      variant="pcn"
                      size="sm"
                      disabled={busyId === post.id}
                      onClick={() => handleApprove(post)}
                    >
                      <Check className="mr-1.5 size-3.5" />
                      aprobar
                    </Button>
                  )}
                  {post.status !== 'REJECTED' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyId === post.id}
                      onClick={() => {
                        setRejecting(post);
                        setRejectNote(post.reviewNote ?? '');
                      }}
                      className="text-red-400 hover:text-red-300"
                    >
                      <X className="mr-1.5 size-3.5" />
                      {post.status === 'APPROVED' ? 'despublicar' : 'rechazar'}
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </RuledGrid>
        </SearchHighlight>
      )}

      {/* Vista previa del artículo */}
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 text-left">
              {preview && <BlogStatusTag status={preview.status} />}
              <span>{preview?.title}</span>
            </DialogTitle>
            {preview && (
              <DialogDescription className="text-left font-mono text-xs">
                por {preview.author.name} · ~{preview.readingMinutes} min · {preview.summary}
              </DialogDescription>
            )}
          </DialogHeader>
          {preview && (
            <div className="space-y-4 border-t border-dashed border-pcnGreen-200 pt-4">
              {preview.coverImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.coverImageUrl}
                  alt={preview.title}
                  className="max-h-64 w-full border border-pcnGreen-200 object-cover"
                />
              )}
              <Markdown content={preview.content} />
            </div>
          )}
          {preview && (
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(null)}>
                cerrar
              </Button>
              {preview.status !== 'REJECTED' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId === preview.id}
                  className="text-red-400 hover:text-red-300"
                  onClick={() => {
                    setRejecting(preview);
                    setRejectNote(preview.reviewNote ?? '');
                  }}
                >
                  {preview.status === 'APPROVED' ? 'despublicar' : 'rechazar'}
                </Button>
              )}
              {preview.status !== 'APPROVED' && (
                <Button
                  type="button"
                  variant="pcn"
                  size="sm"
                  disabled={busyId === preview.id}
                  onClick={() => handleApprove(preview)}
                >
                  aprobar y publicar
                </Button>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialogo para rechazar/despublicar con feedback opcional */}
      <Dialog
        open={!!rejecting}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setRejectNote('');
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {rejecting?.status === 'APPROVED' ? 'Despublicar artículo' : 'Rechazar artículo'}
            </DialogTitle>
            <DialogDescription>
              Dejá un comentario opcional para que {rejecting?.author.name} sepa qué mejorar antes
              de volver a enviarlo.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectNote}
            onChange={(event) => setRejectNote(event.target.value)}
            placeholder="Ej: Está muy bueno el tema, sumá un ejemplo de código y revisá el título."
            maxLength={500}
            className="min-h-24 font-mono text-xs"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setRejecting(null);
                setRejectNote('');
              }}
            >
              cancelar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!rejecting || busyId === rejecting.id}
              onClick={handleConfirmReject}
              className="text-red-400 hover:text-red-300"
            >
              confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
