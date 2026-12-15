'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CalendarClock, Check, FileText, Send, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { setSocialPostStatus } from '@/actions/social-posts/social-posts';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { displayName } from '@/lib/people-names';
import { actionErrorMessage } from '@/lib/rate-limit-messages';
import type { SocialPostRow } from '@/lib/social-posts';
import { cn } from '@/lib/utils';
import {
  SOCIAL_CHANNELS,
  SOCIAL_STATUSES,
  socialChannelKeys,
  socialStatusKeys,
  type SocialChannel,
  type SocialStatus,
} from '@/schemas/social-post-schema';

const STATUS_FLAGS: Record<SocialStatus, string> = {
  DRAFT: '--borradores',
  APPROVED: '--aprobadas',
  SCHEDULED: '--programadas',
  PUBLISHED: '--publicadas',
};

const STATUS_TAG: Record<SocialStatus, string> = {
  DRAFT: 'border-amber-400/60 text-amber-300',
  APPROVED: 'border-sky-400/60 text-sky-300',
  SCHEDULED: 'border-violet-400/60 text-violet-300',
  PUBLISHED: 'border-pcnGreen-600 text-pcnGreen',
};

const dateTime = new Intl.DateTimeFormat('es-AR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'America/Argentina/Buenos_Aires',
});

const formatDate = (date: Date | string) => dateTime.format(new Date(date));

const flagClassName = (active: boolean) =>
  cn(
    'flex h-8 shrink-0 items-center gap-1.5 rounded-sm border px-3 font-mono text-xs transition-colors',
    active
      ? 'border-pcnGreen-600 bg-pcnGreen-100 text-pcnGreen'
      : 'border-pcnGreen-200 text-muted-foreground hover:border-pcnGreen-400 hover:text-foreground',
  );

const postName = (post: SocialPostRow) =>
  post.title || post.text.split('\n')[0]?.slice(0, 80) || SOCIAL_CHANNELS[post.channel];

/**
 * The review queue of /admin/redes: each post with its text as it goes out and its pieces in
 * carousel order. Drafts get approved here; Claude (or an admin) schedules them and marks them
 * published with their link.
 */
export function SocialPostReview({ posts }: { posts: SocialPostRow[] }) {
  const router = useRouter();
  const [status, setStatus] = useState<SocialStatus>('DRAFT');
  const [channel, setChannel] = useState<SocialChannel | 'ALL'>('ALL');
  const [busy, setBusy] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<SocialPostRow | null>(null);
  const [publishedUrl, setPublishedUrl] = useState('');

  const visible = useMemo(
    () =>
      posts.filter(
        (post) => post.status === status && (channel === 'ALL' || post.channel === channel),
      ),
    [posts, status, channel],
  );

  const countOf = (value: SocialStatus) =>
    posts.filter((post) => post.status === value && (channel === 'ALL' || post.channel === channel))
      .length;

  const move = async (post: SocialPostRow, next: SocialStatus, url?: string) => {
    setBusy(post.id);
    try {
      await setSocialPostStatus(post.id, {
        status: next,
        ...(url && { publishedUrl: url }),
      });
      toast.success(`Quedó ${SOCIAL_STATUSES[next]}`);
      setPublishing(null);
      router.refresh();
    } catch (error) {
      toast.error(actionErrorMessage(error, 'No se pudo cambiar el estado'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mb-14">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {socialStatusKeys.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
            className={flagClassName(status === value)}
          >
            {STATUS_FLAGS[value]}
            <span className="text-[10px] tabular-nums opacity-60">{countOf(value)}</span>
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-pcnGreen-200" />
        {(['ALL', ...socialChannelKeys] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={channel === value}
            onClick={() => setChannel(value)}
            className={flagClassName(channel === value)}
          >
            {value === 'ALL' ? 'todas' : SOCIAL_CHANNELS[value]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          command={`ls ~/redes ${STATUS_FLAGS[status]}`}
          title={
            status === 'DRAFT' ? 'No hay publicaciones para revisar' : 'No hay publicaciones acá'
          }
          description="Claude guarda acá las publicaciones de redes que prepara, con create_social_post del MCP."
        />
      ) : (
        <RuledGrid className="grid-cols-1">
          {visible.map((post) => (
            <article
              key={post.id}
              id={post.id}
              aria-label={postName(post)}
              className={cn(ruledCellClassName, 'flex scroll-mt-24 flex-col gap-3 p-3 lg:flex-row')}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
                  <span className="rounded-sm border border-pcnGreen-200 px-1 text-[10px] text-pcnGreen-600 uppercase">
                    {SOCIAL_CHANNELS[post.channel]}
                  </span>
                  <span
                    className={cn(
                      'rounded-sm border px-1 text-[10px] uppercase',
                      STATUS_TAG[post.status],
                    )}
                  >
                    {SOCIAL_STATUSES[post.status]}
                  </span>
                  <span className="truncate font-semibold">{postName(post)}</span>
                </div>

                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                  {post.scheduledFor && (
                    <span className="flex items-center gap-1">
                      <CalendarClock className="size-3" aria-hidden />
                      {formatDate(post.scheduledFor)}
                    </span>
                  )}
                  {post.event && (
                    <Link href={`/eventos/${post.event.id}`} className="hover:text-pcnGreen">
                      evento: {post.event.name}
                    </Link>
                  )}
                  {post.createdBy && <span>por {displayName(post.createdBy.name)}</span>}
                  {post.approvedBy && <span>aprobó {displayName(post.approvedBy.name)}</span>}
                  {post.publishedUrl && (
                    <a
                      href={post.publishedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-0.5 text-pcnGreen hover:underline"
                    >
                      ver publicación
                      <ArrowUpRight className="size-3" aria-hidden />
                    </a>
                  )}
                </p>

                {post.text ? (
                  <p className="text-sm whitespace-pre-wrap text-foreground/90">{post.text}</p>
                ) : (
                  <p className="font-mono text-xs text-muted-foreground">(sin texto)</p>
                )}

                {post.images.length > 0 && (
                  <ol aria-label="Imágenes en orden" className="flex gap-2 overflow-x-auto pb-1">
                    {post.images.map((src, index) => (
                      <li key={`${src}-${index}`} className="relative shrink-0">
                        <a href={src} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={`Imagen ${index + 1} de ${post.images.length}`}
                            loading="lazy"
                            className="h-40 w-auto border border-pcnGreen-200 object-cover"
                          />
                        </a>
                        <span className="absolute top-1 left-1 bg-black/70 px-1 font-mono text-[10px] text-white">
                          {index + 1}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}

                {post.pdfUrl && (
                  <a
                    href={post.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-fit items-center gap-1.5 font-mono text-xs hover:text-pcnGreen"
                  >
                    <FileText className="size-3.5" aria-hidden />
                    PDF del carrusel
                  </a>
                )}
              </div>

              <div className="flex shrink-0 items-start gap-2">
                {post.status === 'DRAFT' && (
                  <Button
                    variant="pcn"
                    size="sm"
                    onClick={() => move(post, 'APPROVED')}
                    disabled={busy === post.id}
                    aria-label={`Aprobar: ${postName(post)}`}
                  >
                    <Check className="mr-1.5 size-3.5" />
                    aprobar
                  </Button>
                )}
                {post.status !== 'PUBLISHED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPublishedUrl(post.publishedUrl ?? '');
                      setPublishing(post);
                    }}
                    disabled={busy === post.id}
                    aria-label={`Marcar publicada: ${postName(post)}`}
                  >
                    <Send className="mr-1.5 size-3.5" />
                    publicada
                  </Button>
                )}
                {post.status !== 'DRAFT' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => move(post, 'DRAFT')}
                    disabled={busy === post.id}
                    aria-label={`Volver a borrador: ${postName(post)}`}
                  >
                    <Undo2 className="mr-1.5 size-3.5" />
                    borrador
                  </Button>
                )}
              </div>
            </article>
          ))}
        </RuledGrid>
      )}

      <Dialog open={!!publishing} onOpenChange={(open) => !open && setPublishing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar como publicada</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (publishing) move(publishing, 'PUBLISHED', publishedUrl.trim() || undefined);
            }}
          >
            <label className="flex flex-col gap-1.5 font-mono text-xs">
              link a la publicación (opcional en una story)
              <Input
                type="url"
                value={publishedUrl}
                onChange={(event) => setPublishedUrl(event.target.value)}
                placeholder="https://www.instagram.com/p/..."
              />
            </label>
            <Button type="submit" variant="pcn" disabled={!!publishing && busy === publishing.id}>
              guardar
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
