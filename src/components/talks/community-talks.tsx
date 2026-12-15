'use client';

import { useMemo, useState } from 'react';
import { youtubeId } from '@/lib/youtube';
import { RuledGrid } from '@/components/ui/ruled-grid';
import { SearchBar } from '@/components/ui/search-bar';
import { SearchHighlight } from '@/components/ui/search-highlight';
import { cn } from '@/lib/utils';
import { useVideoMarks } from '@/hooks/use-video-marks';
import {
  TalkCell,
  TalkMediaDialogs,
  talkDate,
  talkLocation,
  hasSlides,
  type TalkVideoMarks,
  type TalkWithEvent,
} from './talk-cell';

export type { TalkWithEvent } from './talk-cell';

const FILTERS = [
  { value: 'todas', label: 'todas' },
  { value: 'video', label: 'con video' },
  { value: 'slides', label: 'con slides' },
  { value: 'despues', label: 'ver después' },
] as const;

type Filter = (typeof FILTERS)[number]['value'];

interface Props {
  talks: TalkWithEvent[];
  isAdmin: boolean;
  onEdit: (_talk: TalkWithEvent) => void;
  onDelete: (_talk: TalkWithEvent) => void;
}

/** The community's own talks: search and filters, grouped by year on the ruled grid. */
export function CommunityTalks({ talks, isAdmin, onEdit, onDelete }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todas');
  const [playing, setPlaying] = useState<TalkWithEvent | null>(null);
  const [slides, setSlides] = useState<TalkWithEvent | null>(null);
  const videoMarks = useVideoMarks();
  const marksFor = (talk: TalkWithEvent): TalkVideoMarks | undefined => {
    const id = youtubeId(talk.videoUrl);
    return id
      ? {
          watched: videoMarks.watched.has(id),
          later: videoMarks.later.has(id),
          onToggleWatched: () => videoMarks.toggleWatched(id),
          onToggleLater: () => videoMarks.toggleLater(id),
        }
      : undefined;
  };

  // Numbered oldest first, so #001 is the community's first talk and the number never changes.
  const numbers = useMemo(
    () => new Map(talks.map((talk, i) => [talk.id, talks.length - i])),
    [talks],
  );

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = talks.filter((talk) => {
      if (filter === 'video' && !talk.videoUrl) return false;
      if (filter === 'slides' && !hasSlides(talk)) return false;
      if (filter === 'despues' && !videoMarks.later.has(youtubeId(talk.videoUrl) ?? '')) {
        return false;
      }
      if (!needle) return true;
      return [
        talk.title,
        talk.event?.name,
        talk.manualEventTitle,
        talkLocation(talk),
        ...talk.speakers.map((s) => s.speakerName),
      ].some((field) => field?.toLowerCase().includes(needle));
    });

    const byYear = new Map<string, TalkWithEvent[]>();
    for (const talk of visible) {
      const year = talkDate(talk)?.getFullYear().toString() ?? 'sin fecha';
      byYear.set(year, [...(byYear.get(year) ?? []), talk]);
    }
    return [...byYear.entries()];
  }, [talks, query, filter, videoMarks.later]);

  const visibleCount = groups.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-x border-t border-pcnGreen-200 bg-black/60 px-3 py-2">
        <SearchBar
          searchQuery={query}
          setSearchQuery={setQuery}
          placeholder="título, speaker o evento"
          label="Buscar charlas por título, speaker o evento"
          className="h-8 max-w-sm flex-1"
        />
        <span
          className="ml-auto flex h-8 border border-pcnGreen-200 font-mono text-[11px]"
          role="group"
          aria-label="Filtrar charlas"
        >
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'border-r border-pcnGreen-200 px-2 transition-colors last:border-r-0',
                filter === value
                  ? 'bg-pcnGreen text-black'
                  : 'text-muted-foreground hover:bg-pcnGreen/[0.06] hover:text-pcnGreen',
              )}
            >
              {label}
            </button>
          ))}
        </span>
      </div>

      {visibleCount === 0 ? (
        <p className="border border-dashed border-pcnGreen-200 py-10 text-center font-mono text-sm text-muted-foreground">
          <span className="text-pcnGreen">0 matches</span> ·{' '}
          {filter === 'despues' && !query.trim()
            ? 'no guardaste ninguna charla para ver después'
            : 'ninguna charla coincide con la búsqueda'}
        </p>
      ) : (
        groups.map(([year, items]) => (
          <section key={year} aria-labelledby={`charlas-${year}`}>
            <h2
              id={`charlas-${year}`}
              className="flex items-center gap-3 border-x border-t border-pcnGreen-200 bg-background px-3 py-1.5 font-mono text-xs"
            >
              <span className="font-semibold text-pcnGreen text-glow">## {year}</span>
              <span
                aria-hidden
                className="h-px flex-1 bg-[repeating-linear-gradient(90deg,hsl(var(--border))_0_4px,transparent_4px_8px)] opacity-60"
              />
              <span className="text-muted-foreground tabular-nums">
                {items.length} {items.length === 1 ? 'charla' : 'charlas'}
              </span>
            </h2>
            {/* Big cells: 3 per row on large screens (4 only on very wide ones), like the skeleton. */}
            <SearchHighlight query={query}>
              <RuledGrid className="grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {items.map((talk) => (
                  <TalkCell
                    key={talk.id}
                    talk={talk}
                    index={numbers.get(talk.id) ?? 0}
                    isAdmin={isAdmin}
                    onPlay={() => setPlaying(talk)}
                    onSlides={() => setSlides(talk)}
                    onEdit={() => onEdit(talk)}
                    onDelete={() => onDelete(talk)}
                    marks={marksFor(talk)}
                  />
                ))}
              </RuledGrid>
            </SearchHighlight>
          </section>
        ))
      )}

      <TalkMediaDialogs
        playing={playing}
        slides={slides}
        onClosePlaying={() => setPlaying(null)}
        onCloseSlides={() => setSlides(null)}
        playingMarks={playing ? marksFor(playing) : undefined}
      />
    </>
  );
}
