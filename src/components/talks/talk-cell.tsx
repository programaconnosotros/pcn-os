'use client';

import { youtubeId } from '@/lib/youtube';
import { useRef } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Clock,
  Edit,
  Eye,
  FileText,
  Images,
  MapPin,
  MoreVertical,
  Play,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Highlight } from '@/components/ui/search-highlight';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ruledCellClassName } from '@/components/ui/ruled-grid';
import { itemAnchorId } from '@/lib/item-link';
import { MarkToggle } from '@/components/ui/mark-toggle';
import { cn } from '@/lib/utils';
import { parallaxStyle, useParallax } from '@/components/photo-gallery/use-parallax';
import type { fetchPublicTalks } from '@/actions/talks/fetch-public-talks';

export type TalkWithEvent = Awaited<ReturnType<typeof fetchPublicTalks>>[number];

export const talkDate = (talk: TalkWithEvent) => {
  const date = talk.event?.date ?? talk.manualEventDate;
  return date ? new Date(date) : null;
};

export const formatDate = (date: Date) =>
  date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const talkLocation = (talk: TalkWithEvent) =>
  talk.event
    ? talk.event.isOnline
      ? 'online'
      : [talk.event.placeName, talk.event.city].filter(Boolean).join(', ')
    : (talk.manualEventLocation ?? '');

/** The watch marks of one talk's recording, keyed by its YouTube id like every video. */
export interface TalkVideoMarks {
  watched: boolean;
  later: boolean;
  onToggleWatched: () => void;
  onToggleLater: () => void;
}

const VideoMarkToggles = ({ marks }: { marks: TalkVideoMarks }) => (
  <>
    <MarkToggle
      active={marks.later}
      onToggle={marks.onToggleLater}
      icon={Clock}
      label="después"
      title={marks.later ? 'Sacar de ver después' : 'Guardar para ver después'}
    />
    <MarkToggle
      active={marks.watched}
      onToggle={marks.onToggleWatched}
      icon={Eye}
      label="visto"
      title={marks.watched ? 'Desmarcar como visto' : 'Marcar como visto'}
    />
  </>
);

export const hasSlides = (talk: TalkWithEvent) => talk.slideImages.length > 0 || !!talk.slidesUrl;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');

// Cover for talks without a portrait or video: the title's initials over a dotted grid.
const Placeholder = ({ title }: { title: string }) => (
  <span className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle,rgba(4,244,190,0.18)_1px,transparent_1px)] bg-size-[12px_12px]">
    <span className="font-mono text-4xl font-bold tracking-tighter text-pcnGreen/80 text-glow">
      {initials(title)}
      <span className="animate-blink">_</span>
    </span>
  </span>
);

interface TalkCellProps {
  talk: TalkWithEvent;
  /** The talk's #number on /charlas; left out where it isn't known, like a profile. */
  index?: number;
  /** Shows the whole title, speakers, event and place instead of cutting them short. */
  fullText?: boolean;
  isAdmin: boolean;
  onPlay: () => void;
  onSlides: () => void;
  /** Only reachable from the admin menu, so cells shown to everyone can leave them out. */
  onEdit?: () => void;
  onDelete?: () => void;
  /**
   * Watched / "ver después" for a talk with a YouTube recording. Only online talks are recorded:
   * in-person ones can't be watched afterwards, so they never get marks.
   */
  marks?: TalkVideoMarks;
}

const coverClassName =
  'size-full brightness-[0.8] saturate-[0.7] transition duration-500 ease-out group-hover:brightness-100 group-hover:saturate-100 group-focus-within:brightness-100 group-focus-within:saturate-100';

const cornerClassName =
  'pointer-events-none absolute size-3 border-pcnGreen opacity-0 transition-all duration-300 group-hover:opacity-100 group-focus-within:opacity-100';

const linkClass =
  'relative z-10 inline-flex items-center gap-1 rounded-sm border border-pcnGreen-200 px-1.5 py-0.5 font-mono text-[10px] text-pcnGreen-700 transition-colors hover:border-pcnGreen-500 hover:text-pcnGreen';

export const TalkCell = ({
  talk,
  index,
  fullText = false,
  isAdmin,
  onPlay,
  onSlides,
  onEdit,
  onDelete,
  marks,
}: TalkCellProps) => {
  const videoId = youtubeId(talk.videoUrl);
  const videoMarks = videoId ? marks : undefined;
  const date = talkDate(talk);
  const location = talkLocation(talk);
  const eventTitle = talk.event?.name ?? talk.manualEventTitle;
  const avatars = talk.speakers.filter((speaker) => speaker.user?.image);
  // Videos that aren't on YouTube can't be embedded, so they open in a new tab instead.
  const primaryAction = videoId ? onPlay : talk.slideImages.length > 0 ? onSlides : null;
  const frameRef = useRef<HTMLSpanElement>(null);
  const cut = fullText ? 'wrap-break-word' : 'truncate';
  useParallax(frameRef);

  return (
    <article
      id={itemAnchorId(talk.id)}
      className={cn(ruledCellClassName, 'relative flex group flex-col gap-2.5 p-3')}
    >
      {/* Same window as the gallery photos: a dimmed, scanlined cover that powers up on hover, with
          lit corner brackets and an oversized layer drifting with the scroll and the pointer. */}
      <span
        ref={frameRef}
        className="relative block aspect-square overflow-hidden rounded-sm border border-pcnGreen-200 bg-black transition-colors group-hover:border-pcnGreen-500"
      >
        <span
          aria-hidden
          style={parallaxStyle}
          className={cn(
            'absolute inset-x-0 top-[-5%] block h-[110%] transition-[transform,opacity,filter] duration-150 ease-out will-change-transform',
            videoMarks?.watched && 'opacity-50 filter-[grayscale(0.8)]',
          )}
        >
          {talk.portraitUrl ? (
            // Portraits are square flyers with their own text, so they're shown whole.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={talk.portraitUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className={cn(coverClassName, 'object-contain group-hover:scale-[1.04]')}
            />
          ) : videoId ? (
            // hqdefault is 4:3 with letterbox bars baked in; the scale crops them off.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              decoding="async"
              className={cn(coverClassName, 'scale-[1.34] object-cover group-hover:scale-[1.4]')}
            />
          ) : (
            <Placeholder title={talk.title} />
          )}
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.22)_0_1px,transparent_1px_3px)] transition-opacity duration-500 group-hover:opacity-0"
        />

        {index !== undefined && (
          <span className="absolute top-1.5 left-1.5 rounded-sm bg-black/70 px-1 font-mono text-[10px] text-pcnGreen-600 tabular-nums backdrop-blur-xs">
            #{String(index).padStart(3, '0')}
          </span>
        )}

        {videoMarks?.watched && (
          <span className="absolute top-1.5 right-1.5 flex items-center gap-1 bg-pcnGreen px-1 font-mono text-[10px] font-semibold tracking-wider text-black uppercase shadow-[0_0_10px_rgba(4,244,190,0.7)]">
            <Eye className="size-3" />
            visto
          </span>
        )}

        {videoId && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-10 items-center justify-center rounded-sm border border-pcnGreen-500 bg-black/70 text-pcnGreen opacity-0 shadow-[0_0_18px_-4px_rgba(4,244,190,0.8)] transition-all duration-200 group-hover:scale-110 group-hover:opacity-100">
              <Play className="size-4 fill-current" />
            </span>
          </span>
        )}

        <span aria-hidden className={cn(cornerClassName, 'top-1 left-1 border-t-2 border-l-2')} />
        <span aria-hidden className={cn(cornerClassName, 'top-1 right-1 border-t-2 border-r-2')} />
        <span
          aria-hidden
          className={cn(cornerClassName, 'bottom-1 left-1 border-b-2 border-l-2')}
        />
        <span
          aria-hidden
          className={cn(cornerClassName, 'right-1 bottom-1 border-r-2 border-b-2')}
        />
      </span>

      <div className="flex items-start gap-2">
        {primaryAction ? (
          // Stretches over the whole cell so any click plays the talk (links sit above it).
          <button
            type="button"
            onClick={primaryAction}
            className={cn(
              // Titles always show whole: the cell grows instead of cutting them.
              'min-w-0 flex-1 text-left font-mono text-sm leading-snug font-semibold wrap-break-word group-hover:text-pcnGreen after:absolute after:inset-0 focus-visible:outline-hidden focus-visible:after:ring-1 focus-visible:after:ring-pcnGreen focus-visible:after:ring-inset',
            )}
          >
            <Highlight text={talk.title} />
          </button>
        ) : (
          <h3 className="min-w-0 flex-1 font-mono text-sm leading-snug font-semibold wrap-break-word">
            <Highlight text={talk.title} />
          </h3>
        )}
        {isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label="Opciones de la charla"
                title="Opciones de la charla"
                variant="ghost"
                size="icon"
                className="relative z-10 -mt-1 -mr-1 h-6 w-6"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Edit className="mr-2 h-4 w-4" />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="flex flex-col gap-0.5 font-mono text-[11px]">
        {talk.speakers.length > 0 && (
          <p className={cn('flex items-center gap-1.5 text-muted-foreground', cut)}>
            {avatars.length > 0 ? (
              <span className="flex shrink-0 -space-x-1.5">
                {avatars.slice(0, 3).map((speaker) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={speaker.id}
                    src={speaker.user!.image!}
                    alt=""
                    className="size-4 rounded-full border border-pcnGreen-500 bg-black object-cover"
                  />
                ))}
              </span>
            ) : (
              <span className="text-pcnGreen-500">@</span>
            )}
            <span className={cut}>
              {talk.speakers.map((speaker, i) => (
                <span key={speaker.id}>
                  {i > 0 && ', '}
                  {speaker.user ? (
                    <Link
                      href={`/perfil/${speaker.user.id}`}
                      className="relative z-10 hover:text-pcnGreen hover:underline"
                    >
                      <Highlight text={speaker.speakerName} />
                    </Link>
                  ) : (
                    <Highlight text={speaker.speakerName} />
                  )}
                </span>
              ))}
            </span>
          </p>
        )}
        {eventTitle && (
          <p className={cn('text-muted-foreground/70', cut)}>
            <span className="text-pcnGreen-500">$ </span>
            {talk.event?.id ? (
              <Link
                href={`/eventos/${talk.event.id}`}
                className="relative z-10 hover:text-pcnGreen hover:underline"
              >
                <Highlight text={eventTitle} />
              </Link>
            ) : (
              <Highlight text={eventTitle} />
            )}
          </p>
        )}
        {(date || location) && (
          <p
            className={cn(
              'flex gap-1 text-muted-foreground/60',
              fullText ? 'flex-col' : 'items-center truncate',
            )}
          >
            {date && <span className="text-pcnGreen-600 tabular-nums">{formatDate(date)}</span>}
            {date && location && !fullText && <span>·</span>}
            {location &&
              (fullText ? (
                <span>
                  <MapPin className="mr-1 inline size-3 align-[-2px] text-pcnGreen-500" />
                  <Highlight text={location} />
                </span>
              ) : (
                <>
                  <MapPin className="size-3 shrink-0 text-pcnGreen-500" />
                  <span className="truncate">
                    <Highlight text={location} />
                  </span>
                </>
              ))}
          </p>
        )}
      </div>

      {(talk.videoUrl || hasSlides(talk)) && (
        <div className="mt-auto flex flex-wrap gap-1.5">
          {talk.videoUrl &&
            (videoId ? (
              <button type="button" onClick={onPlay} className={linkClass}>
                <Play className="size-3 fill-current" />
                video
              </button>
            ) : (
              <a
                href={talk.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                <Play className="size-3 fill-current" />
                video
                <ArrowUpRight className="size-3" />
              </a>
            ))}
          {talk.slideImages.length > 0 ? (
            <button type="button" onClick={onSlides} className={linkClass}>
              <Images className="size-3" />
              slides · {talk.slideImages.length}
            </button>
          ) : talk.slidesUrl ? (
            <a
              href={talk.slidesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              <FileText className="size-3" />
              slides
              <ArrowUpRight className="size-3" />
            </a>
          ) : null}
          {videoMarks && (
            <span className="ml-auto flex gap-1.5">
              <VideoMarkToggles marks={videoMarks} />
            </span>
          )}
        </div>
      )}
    </article>
  );
};

interface TalkMediaDialogsProps {
  playing: TalkWithEvent | null;
  slides: TalkWithEvent | null;
  onClosePlaying: () => void;
  onCloseSlides: () => void;
  /** The marks of the talk playing, when the page keeps them. */
  playingMarks?: TalkVideoMarks;
}

/** The in-place YouTube player and slides carousel opened from a talk cell. */
export const TalkMediaDialogs = ({
  playing,
  slides,
  onClosePlaying,
  onCloseSlides,
  playingMarks,
}: TalkMediaDialogsProps) => {
  const playingId = youtubeId(playing?.videoUrl ?? null);

  return (
    <>
      <Dialog open={!!playing} onOpenChange={(open) => !open && onClosePlaying()}>
        {playing && playingId && (
          <DialogContent className="flex w-[min(94vw,calc((100dvh-7.5rem)*16/9))] max-w-5xl flex-col gap-0 overflow-hidden rounded-sm border border-pcnGreen-300 bg-black p-0 [&>button:last-child]:top-2.5">
            <header className="flex items-center gap-3 border-b border-pcnGreen-200 py-2 pr-12 pl-3 font-mono">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-sm font-semibold">
                  {playing.title}
                </DialogTitle>
                <DialogDescription className="truncate text-[11px] text-pcnGreen-600">
                  <span className="text-pcnGreen-500">@ </span>
                  {playing.speakers.map((s) => s.speakerName).join(', ')}
                  {talkDate(playing) && ` · ${formatDate(talkDate(playing)!)}`}
                </DialogDescription>
              </div>
              {playingMarks && (
                <span className="flex shrink-0 gap-1.5">
                  <VideoMarkToggles marks={playingMarks} />
                </span>
              )}
              <a
                href={playing.videoUrl!}
                target="_blank"
                rel="noopener noreferrer"
                title="Ver en YouTube"
                className="flex shrink-0 items-center gap-1 rounded-sm border border-pcnGreen-200 px-2 py-1 text-[11px] text-pcnGreen-700 transition-colors hover:border-pcnGreen-500 hover:text-pcnGreen"
              >
                <span className="max-sm:hidden">youtube</span>
                <ArrowUpRight className="size-3.5" />
              </a>
            </header>
            <iframe
              key={playingId}
              src={`https://www.youtube-nocookie.com/embed/${playingId}?autoplay=1&rel=0`}
              title={playing.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="aspect-video w-full border-0"
            />
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!slides} onOpenChange={(open) => !open && onCloseSlides()}>
        {slides && (
          <DialogContent className="max-w-4xl gap-3 rounded-sm border border-pcnGreen-300 bg-black px-16 font-mono">
            <DialogTitle className="text-sm font-semibold">{slides.title}</DialogTitle>
            <DialogDescription className="sr-only">Slides de la charla</DialogDescription>
            <Carousel>
              <CarouselContent>
                {slides.slideImages.map((slide, i) => (
                  <CarouselItem key={i}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={slide}
                      alt={`Slide ${i + 1} de ${slides.slideImages.length}`}
                      className="h-auto w-full rounded-sm border border-pcnGreen-200"
                    />
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious />
              <CarouselNext />
            </Carousel>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
};
