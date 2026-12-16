'use client';

import { EmptyState } from '@/components/empty-state';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageTitle } from '@/components/ui/page-title';
import { StickyHeader } from '@/components/ui/sticky-header';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { conversations, type Conversation } from '@/data/whatsapp-conversations';
import { SearchBar } from '@/components/ui/search-bar';
import { CollapsibleFilters } from '@/components/ui/collapsible-filters';
import { ActivityGraph, type MonthActivity } from '@/components/conversations/activity-graph';
import { ConversationRow } from '@/components/conversations/conversation-row';
import { ConversationDialog } from '@/components/conversations/conversation-dialog';
import { ProfileLinksContext } from '@/components/conversations/participant-chip';
import { ConversationEventsContext } from '@/components/conversations/conversation-event';
import type { LinkedUser } from '@/lib/identity-links';
import Link from 'next/link';
import {
  CONVERSATION_PARAM,
  isGroupThread,
  monthName,
  shortHash,
} from '@/components/conversations/conversation-utils';
import { normalize } from '@/lib/search-highlight';

const TOP_VOICES = 8;

/** Months of conversations mounted at first, and how many more each time the end comes near. */
export const MONTHS_PER_PAGE = 2;

/** `?filtro=grupales` (the sidebar's "Con muchos participantes") opens with that flag on. */
export const FILTER_PARAM = 'filtro';
const GROUP_FILTER = 'grupales';

const monthKey = (date: string) => date.slice(0, 7);

const sortedConversations = [...conversations].sort((a, b) => b.date.localeCompare(a.date));

const allMonthKeys = Array.from(new Set(sortedConversations.map((c) => monthKey(c.date)))).sort();

const participantCounts = (() => {
  const counts = new Map<string, number>();
  for (const { participants } of conversations)
    for (const name of participants) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
})();

const stats = [
  { label: 'charlas', value: conversations.length },
  { label: 'meses', value: allMonthKeys.length },
  { label: 'voces', value: participantCounts.length },
  {
    label: 'con muchos participantes',
    value: conversations.filter(isGroupThread).length,
    lit: true,
  },
];

function Stat({ label, value, lit }: { label: string; value: number; lit?: boolean }) {
  return (
    <div className={cn(ruledCellClassName, 'flex flex-col gap-0.5 px-3 py-2 font-mono')}>
      <span className="text-[10px] tracking-[0.2em] text-muted-foreground uppercase">{label}</span>
      <span
        className={cn(
          'text-2xl leading-none font-semibold tabular-nums',
          lit ? 'text-pcnGreen [text-shadow:0_0_14px_rgba(4,244,190,0.6)]' : 'text-foreground',
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Flag({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-sm border px-2.5 font-mono text-[11px] transition-all',
        active
          ? 'border-pcnGreen-600 bg-pcnGreen/10 text-pcnGreen shadow-[0_0_18px_-6px_rgba(4,244,190,0.6)]'
          : 'border-pcnGreen-200 text-muted-foreground hover:border-pcnGreen-600 hover:text-pcnGreen',
      )}
    >
      <span className="text-pcnGreen-600">[{active ? 'x' : ' '}]</span>
      {children}
    </button>
  );
}

interface ConversationsClientProps {
  profiles: Record<string, LinkedUser>;
  /** Event id → name, for the events some conversations happened at. */
  events: Record<string, string>;
  isAdmin: boolean;
}

export function ConversationsClient({ profiles, events, isAdmin }: ConversationsClientProps) {
  const searchParams = useSearchParams();
  const filterParam = searchParams.get(FILTER_PARAM);
  const [searchTerm, setSearchTerm] = useState('');
  const [groupOnly, setGroupOnly] = useState(filterParam === GROUP_FILTER);
  // Following the sidebar's links while already here changes the param without a remount.
  const [prevFilterParam, setPrevFilterParam] = useState(filterParam);
  if (prevFilterParam !== filterParam) {
    setPrevFilterParam(filterParam);
    setGroupOnly(filterParam === GROUP_FILTER);
  }
  const [participant, setParticipant] = useState<string | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Profiles and global search link here with `?c=<hash>`: open that conversation's dialog over
  // the full, unfiltered list, then drop the param so closing it leaves a clean URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    const hash = url.searchParams.get(CONVERSATION_PARAM);
    if (!hash) return;
    const index = sortedConversations.findIndex((c) => shortHash(c) === hash);
    if (index !== -1) setOpenIndex(index);
    url.searchParams.delete(CONVERSATION_PARAM);
    window.history.replaceState(window.history.state, '', url);
  }, []);

  const toggleParticipant = (name: string) =>
    setParticipant((current) => (current === name ? null : name));

  // Filtering from inside the dialog changes the list under it, so close it first.
  const filterFromDialog = (name: string) => {
    setOpenIndex(null);
    toggleParticipant(name);
  };

  const filtered = useMemo(() => {
    const query = normalize(searchTerm.trim());
    return sortedConversations.filter(
      (c) =>
        (!groupOnly || isGroupThread(c)) &&
        (!participant || c.participants.includes(participant)) &&
        (!query ||
          normalize(c.title).includes(query) ||
          normalize(c.summary).includes(query) ||
          c.participants.some((name) => normalize(name).includes(query))),
    );
  }, [searchTerm, groupOnly, participant]);

  const grouped = useMemo(() => {
    const groups = new Map<string, Conversation[]>();
    for (const c of filtered) {
      const key = monthKey(c.date);
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    return [...groups.entries()];
  }, [filtered]);

  // Mount a couple of months at a time, more as the visitor scrolls: the whole archive is hundreds
  // of rows. A new search or filter starts over from the newest months.
  const resetKey = `${searchTerm}|${groupOnly}|${participant}`;
  const [visibleMonths, setVisibleMonths] = useState(MONTHS_PER_PAGE);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setVisibleMonths(MONTHS_PER_PAGE);
  }
  const shownGroups = grouped.slice(0, visibleMonths);
  const hasMore = visibleMonths < grouped.length;
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          setVisibleMonths((current) => current + MONTHS_PER_PAGE);
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, visibleMonths]);

  // A month picked in the activity graph may not be mounted yet: mount up to it, then scroll.
  const [pendingMonth, setPendingMonth] = useState<string | null>(null);
  const goToMonth = (key: string) => {
    const index = grouped.findIndex(([month]) => month === key);
    if (index === -1) return;
    setVisibleMonths((current) => Math.max(current, index + 1));
    setPendingMonth(key);
  };
  useEffect(() => {
    if (!pendingMonth) return;
    document.getElementById(`m-${pendingMonth}`)?.scrollIntoView({ behavior: 'smooth' });
    window.history.replaceState(window.history.state, '', `#m-${pendingMonth}`);
    setPendingMonth(null);
  }, [pendingMonth]);

  const activity = useMemo<MonthActivity[]>(
    () =>
      allMonthKeys.map((key) => ({
        key,
        total: conversations.filter((c) => monthKey(c.date) === key).length,
        matches: filtered.filter((c) => monthKey(c.date) === key).length,
      })),
    [filtered],
  );

  const isFiltering = Boolean(searchTerm.trim() || groupOnly || participant);

  // Stats, monthly activity and the most frequent voices (which filter by person).
  const overview = (
    <>
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <RuledGrid className="grid-cols-2 self-start sm:grid-cols-4 xl:grid-cols-2">
          {stats.map((stat) => (
            <Stat key={stat.label} {...stat} />
          ))}
        </RuledGrid>
        <ActivityGraph months={activity} onMonthClick={goToMonth} />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-1 font-mono text-[11px]">
        <span className="mr-1 text-muted-foreground">
          <span className="text-pcnGreen-600">{'// '}</span>voces frecuentes:
        </span>
        {participantCounts.slice(0, TOP_VOICES).map(([name, count]) => (
          <button
            key={name}
            type="button"
            onClick={() => toggleParticipant(name)}
            aria-pressed={participant === name}
            className={cn(
              'border px-1.5 leading-5 transition-colors',
              participant === name
                ? 'border-pcnGreen bg-pcnGreen/15 text-pcnGreen'
                : 'border-pcnGreen-200 text-muted-foreground hover:border-pcnGreen-600 hover:text-pcnGreen',
            )}
          >
            <span className="text-pcnGreen-600">@</span>
            {name}
            <span className="ml-1.5 text-muted-foreground/70 tabular-nums">{count}</span>
          </button>
        ))}
      </div>
    </>
  );

  return (
    <ProfileLinksContext.Provider value={profiles}>
      <ConversationEventsContext.Provider value={events}>
        <div className="flex flex-1 flex-col p-4 pt-0">
          <div className="mt-4">
            <StickyHeader>
              <PageTitle
                path="conversaciones"
                meta={`${conversations.length} charlas destacadas del grupo de WhatsApp y los eventos`}
                action={
                  <>
                    <Link
                      href="/conversaciones/opiniones"
                      className="font-mono text-xs text-pcnGreen-700 hover:text-pcnGreen"
                    >
                      opiniones del grupo →
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/vinculos"
                        className="font-mono text-xs text-pcnGreen-700 hover:text-pcnGreen"
                      >
                        vincular perfiles →
                      </Link>
                    )}
                  </>
                }
              />

              <CollapsibleFilters
                className="mb-4"
                sheet={{
                  title: 'filtros y estadísticas',
                  extras: overview,
                  doneLabel: `ver ${filtered.length} ${filtered.length === 1 ? 'conversación' : 'conversaciones'}`,
                }}
                activeCount={Number(groupOnly) + Number(!!participant)}
                search={
                  <SearchBar
                    searchQuery={searchTerm}
                    setSearchQuery={setSearchTerm}
                    placeholder="conversaciones, temas o personas"
                    label="Buscar conversaciones"
                  />
                }
                aside={
                  <p
                    className="font-mono text-xs text-muted-foreground tabular-nums"
                    aria-live="polite"
                  >
                    <span className={cn(isFiltering ? 'text-pcnGreen' : 'text-foreground')}>
                      {filtered.length}
                    </span>
                    /{conversations.length} resultados
                  </p>
                }
              >
                <Flag active={groupOnly} onClick={() => setGroupOnly(!groupOnly)}>
                  --muchos-participantes
                </Flag>
                {participant && (
                  <button
                    type="button"
                    onClick={() => setParticipant(null)}
                    className="flex h-8 items-center gap-1.5 rounded-sm border border-pcnGreen-600 bg-pcnGreen/10 px-2.5 font-mono text-xs text-pcnGreen"
                  >
                    --author=&quot;{participant}&quot;
                    <X className="size-3.5" />
                    <span className="sr-only">Quitar filtro de persona</span>
                  </button>
                )}
              </CollapsibleFilters>
            </StickyHeader>

            {/* On phones these live in the filters sheet, so the list starts right under the search. */}
            <div className="max-md:hidden">{overview}</div>

            {filtered.length === 0 ? (
              <EmptyState
                command={`grep -i "${searchTerm.trim()}" ~/conversaciones`}
                output="0 resultados"
                title="Ninguna conversación coincide"
                description="Probá con otro tema o con otra palabra."
              />
            ) : (
              <div className="mb-14 space-y-6">
                {shownGroups.map(([key, items]) => {
                  const groupCount = items.filter(isGroupThread).length;
                  return (
                    <section key={key} id={`m-${key}`} className="scroll-mt-4">
                      <h2 className="mb-2 flex items-center gap-2 font-mono text-xs tracking-widest whitespace-nowrap text-muted-foreground uppercase sm:tracking-[0.2em]">
                        <span className="text-pcnGreen">{'>'}</span>
                        <span className="text-foreground">{key}</span>
                        <span>{monthName(key)}</span>
                        <span
                          aria-hidden
                          className="h-px flex-1 bg-linear-to-r from-pcnGreen-400 to-transparent"
                        />
                        <span className="tabular-nums">
                          [{items.length}]
                          {groupCount > 0 && (
                            <span className="ml-2 text-pcnGreen">
                              {groupCount}
                              <span className="sm:hidden"> grupales</span>
                              <span className="hidden sm:inline"> con muchos participantes</span>
                            </span>
                          )}
                        </span>
                      </h2>
                      <RuledGrid className="grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3">
                        {items.map((c) => (
                          <ConversationRow
                            key={`${c.date}-${c.title}`}
                            conversation={c}
                            query={searchTerm}
                            activeParticipant={participant}
                            onParticipantClick={toggleParticipant}
                            onOpen={() => setOpenIndex(filtered.indexOf(c))}
                          />
                        ))}
                      </RuledGrid>
                    </section>
                  );
                })}
                {hasMore && (
                  <div
                    ref={sentinelRef}
                    className="py-4 text-center font-mono text-xs text-muted-foreground tabular-nums"
                    aria-live="polite"
                  >
                    <span className="text-pcnGreen-600">$ </span>cargando meses anteriores…{' '}
                    {shownGroups.length}/{grouped.length}
                  </div>
                )}
              </div>
            )}
          </div>

          <ConversationDialog
            conversations={filtered}
            index={openIndex}
            query={searchTerm}
            activeParticipant={participant}
            onNavigate={setOpenIndex}
            onClose={() => setOpenIndex(null)}
            onParticipantClick={filterFromDialog}
          />
        </div>
      </ConversationEventsContext.Provider>
    </ProfileLinksContext.Provider>
  );
}
