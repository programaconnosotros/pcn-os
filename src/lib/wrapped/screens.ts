import { STANCE } from '@/app/(platform)/conversaciones/opiniones/opinion-timeline';
import type { Stance } from '@/data/opiniones-tecnologia';
import type { AccountStats } from './community';
import type { ConsejoStats, Fortune, TopicStats } from './consejos';
import type { ConversationStats } from './conversations';
import type { EventStats, MostAttended, TalkStats } from './events';
import {
  dayMonth,
  joinNames,
  monthLong,
  monthShort,
  plural,
  pluralWord,
  titleSize,
  type TitleSize,
} from './format';
import type { LinkStats } from './links';
import type { OpinionRow, OpinionStats } from './opinions';
import type { RepoStats } from './repo';

// Every screen of the wrapped as plain data: numbers and strings already worded (pluralized,
// dated, colored), so the client component that draws them never sees a database row. The texts
// are the ones of the design; when a figure is missing the block or line is left out, never
// replaced by a new text.

type Base = {
  /** What follows `wrapped --` on the command line, or null when the screen has no command. */
  command: string | null;
  /** The `// section` heading, or null when it has none. */
  title: string | null;
  /** The line under the command saying the data stops at a date, or null. */
  note: string | null;
};

export type Stat = { value: number; label: string };
export type RankedBar = { label: string; value: number };
export type MonthBar = { label: string; value: number; peak: boolean };
export type StanceColor = { label: string; color: string };
export type OpinionCardData = {
  heading: string;
  name: string;
  detail: string;
  rows: { name: string; ariaLabel: string; colors: string[] }[];
};

export type PortadaScreen = Base & {
  kind: 'portada';
  headline: string;
  tagline: string;
  treeCommand: string;
  branches: string[];
};
export type EventosScreen = Base & {
  kind: 'eventos';
  hero: Stat;
  photos: Stat;
  rows: { title: string; place: string | null; date: string; photos: string | null }[];
  more: string | null;
};
export type ConvocanteScreen = Base & {
  kind: 'convocante';
  subtitle: string;
  name: string;
  /** The step the name is set at: smaller the longer it is, so no word is cut. */
  nameSize: TitleSize;
  meta: string;
  stats: Stat[];
  /** The cover photo of the event. */
  photoUrl: string | null;
  /** Its flyer, shown whole when there is no cover photo. */
  flyerUrl: string | null;
};
export type CharlasScreen = Base & {
  kind: 'charlas';
  hero: Stat;
  stats: Stat[];
  groups: { title: string; date: string; talks: { title: string; speakers: string }[] }[];
  more: string | null;
};
export type ConversacionesScreen = Base & {
  kind: 'conversaciones';
  hero: Stat;
  stats: Stat[];
  range: string | null;
  chart: { ariaLabel: string; bars: MonthBar[] } | null;
  peak: { month: string; count: number } | null;
  busiestHeading: string;
  busiest: { title: string; voices: string }[];
};
export type TemasScreen = Base & {
  kind: 'temas';
  hero: { value: string; label: string } | null;
  stats: Stat[];
  chart: { ariaLabel: string; bars: RankedBar[] } | null;
  comparison: {
    heading: string;
    from: { value: string; label: string };
    to: { value: string; label: string };
  } | null;
  tops: {
    previous: { heading: string; rows: RankedBar[] } | null;
    current: { heading: string; rows: RankedBar[] };
  } | null;
};
export type OpinionesScreen = Base & {
  kind: 'opiniones';
  hero: Stat;
  stats: Stat[];
  stance: { ariaLabel: string; parts: { value: number; color: string; label: string }[] } | null;
  cards: OpinionCardData[];
  newThisYear: string | null;
  legend: StanceColor[];
};
export type LinksScreen = Base & {
  kind: 'links';
  hero: Stat;
  stats: Stat[];
  summary: { count: string; rest: string } | null;
  sites: { ariaLabel: string; bars: RankedBar[] } | null;
  monthly: {
    ariaLabel: string;
    values: number[];
    labels: string[];
    peakIndex: number;
    peakMonth: string;
  } | null;
};
export type ConsejosScreen = Base & {
  kind: 'consejos';
  hero: Stat;
  stats: Stat[];
  origin: string;
  ofTen: { value: number; label: string; boxes: Stat[] } | null;
  fortunes: Fortune[];
};
export type ComunidadScreen = Base & {
  kind: 'comunidad';
  hero: Stat;
  stats: Stat[];
  heading: string;
  blocks: { value: number; label: string; featured: boolean }[];
};
export type RepoScreen = Base & {
  kind: 'repo';
  hero: Stat;
  stats: Stat[];
  weekly: { ariaLabel: string; heading: string; values: number[] } | null;
  rows: Stat[];
  codeLine: string | null;
};
export type CierreScreen = Base & {
  kind: 'cierre';
  year: number;
  name: string;
  theme: string | null;
  grid: Stat[];
  site: string;
};

export type WrappedScreen =
  | PortadaScreen
  | EventosScreen
  | ConvocanteScreen
  | CharlasScreen
  | ConversacionesScreen
  | TemasScreen
  | OpinionesScreen
  | LinksScreen
  | ConsejosScreen
  | ComunidadScreen
  | RepoScreen
  | CierreScreen;

export type WrappedInput = {
  year: number;
  /** The date the consejos stop at (`YYYY-MM-DD`), or null when the data is up to date. */
  cutoff: string | null;
  events: EventStats;
  mostAttended: MostAttended | null;
  /** Signed URL of the most attended event's cover photo, or null. */
  coverUrl: string | null;
  talks: TalkStats;
  conversations: ConversationStats;
  topics: TopicStats;
  opinions: OpinionStats;
  links: LinkStats;
  consejos: ConsejoStats;
  handWritten: number;
  fortunes: Fortune[];
  accounts: AccountStats;
  repo: RepoStats;
};

const STANCES: Stance[] = ['positiva', 'mixta', 'negativa'];

const stat = (value: number, one: string, many: string): Stat => ({
  value,
  label: pluralWord(value, one, many),
});

const monthBars = (values: number[], peak: number | null): MonthBar[] =>
  values.map((value, month) => ({ label: monthShort(month), value, peak: month === peak }));

const tally = (stances: Stance[]) =>
  STANCES.map(
    (stance) => `${stances.filter((s) => s === stance).length} ${STANCE[stance].label}`,
  ).join(', ');

const opinionRows = (rows: OpinionRow[], year: number): OpinionCardData['rows'] =>
  rows.map(({ name, stances }) => ({
    name,
    ariaLabel: `${name} en ${year}: ${tally(stances)}`,
    colors: stances.map((stance) => STANCE[stance].color),
  }));

export const buildWrappedScreens = (input: WrappedInput): WrappedScreen[] => {
  const { year, events, mostAttended, talks, conversations, topics, opinions, links, consejos } =
    input;
  const { accounts, repo } = input;
  const until = input.cutoff ? `datos hasta el ${dayMonth(input.cutoff)}` : null;
  const note = (prefix = '') => (until ? `> ${prefix}${until}` : null);

  const screens: WrappedScreen[] = [];

  screens.push({
    kind: 'portada',
    command: null,
    title: `// wrapped ${year}`,
    note: null,
    headline: `El ${year} de la comunidad`,
    tagline: 'Lo que hicimos y de qué hablamos este año en programaConNosotros.',
    treeCommand: 'tree wrapped/',
    branches: [
      'eventos',
      'charlas',
      'conversaciones',
      'temas',
      'opiniones',
      'links',
      'consejos',
      'comunidad',
      'repo',
      'resumen',
    ],
  });

  screens.push({
    kind: 'eventos',
    command: 'eventos',
    title: '// eventos',
    note: null,
    hero: stat(events.count, 'evento organizado', 'eventos organizados'),
    photos: stat(events.photos, 'foto', 'fotos'),
    rows: events.rows,
    more: events.more > 0 ? `+ ${plural(events.more, 'evento más', 'eventos más')}` : null,
  });

  if (mostAttended) {
    screens.push({
      kind: 'convocante',
      command: 'eventos',
      title: '// eventos',
      note: null,
      subtitle: 'el más convocante',
      name: mostAttended.name,
      nameSize: titleSize(mostAttended.name),
      meta: [mostAttended.date, mostAttended.place].filter(Boolean).join(' · '),
      stats: [
        stat(mostAttended.registrations, 'inscripto', 'inscriptos'),
        stat(mostAttended.photos, 'foto', 'fotos'),
      ],
      photoUrl: input.coverUrl,
      flyerUrl: input.coverUrl ? null : mostAttended.flyerUrl,
    });
  }

  screens.push({
    kind: 'charlas',
    command: 'charlas',
    title: '// charlas',
    note: null,
    hero: stat(talks.count, 'charla', 'charlas'),
    stats: [stat(talks.speakers, 'orador', 'oradores'), stat(talks.events, 'evento', 'eventos')],
    groups: talks.groups,
    more: talks.more > 0 ? `+ ${plural(talks.more, 'charla más', 'charlas más')}` : null,
  });

  const { firstMonth, lastMonth } = conversations;
  screens.push({
    kind: 'conversaciones',
    command: 'conversaciones',
    title: '// conversaciones',
    note: null,
    hero: stat(conversations.count, 'conversación', 'conversaciones'),
    stats: [stat(conversations.voices, 'voz', 'voces'), stat(conversations.days, 'día', 'días')],
    range:
      firstMonth !== null && lastMonth !== null && firstMonth !== lastMonth
        ? `de ${monthLong(firstMonth)} a ${monthLong(lastMonth)}`
        : null,
    chart: conversations.peak
      ? {
          ariaLabel: `Conversaciones por mes en ${year}`,
          bars: monthBars(conversations.byMonth, conversations.peak.month),
        }
      : null,
    peak: conversations.peak
      ? { month: monthLong(conversations.peak.month), count: conversations.peak.count }
      : null,
    busiestHeading: 'las más concurridas',
    busiest: conversations.busiest.map(({ title, voices }) => ({
      title,
      voices: plural(voices, 'voz', 'voces'),
    })),
  });

  const { winner } = topics;
  screens.push({
    kind: 'temas',
    command: 'temas',
    title: '// temas',
    note: note(),
    hero: winner ? { value: winner.name, label: 'el tema del año' } : null,
    stats: [
      {
        value: winner?.count ?? 0,
        label: `de ${plural(topics.total, 'consejo', 'consejos')}`,
      },
      stat(topics.topicCount, 'tema', 'temas'),
    ],
    chart: winner
      ? {
          ariaLabel: `Consejos por tema en ${year}`,
          bars: topics.top10.map(({ name, count }) => ({ label: name, value: count })),
        }
      : null,
    comparison:
      winner && topics.previous
        ? {
            heading: `consejos que hablan de ${winner.name}`,
            from: { value: `${topics.previous.percent}%`, label: String(topics.previous.year) },
            to: { value: `${topics.currentPercent}%`, label: String(year) },
          }
        : null,
    tops: winner
      ? {
          previous: topics.previous
            ? {
                heading: `top ${topics.previous.year}`,
                rows: topics.previous.top3.map(({ name, count }) => ({
                  label: name,
                  value: count,
                })),
              }
            : null,
          current: {
            heading: `top ${year}`,
            rows: topics.top3.map(({ name, count }) => ({ label: name, value: count })),
          },
        }
      : null,
  });

  const byStance = STANCES.map((stance) => ({
    value: opinions.byStance[stance],
    color: STANCE[stance].color,
    label: STANCE[stance].label,
  }));
  const cards: OpinionCardData[] = [];
  if (opinions.mostDiscussed) {
    const { names, count, rows } = opinions.mostDiscussed;
    cards.push({
      heading: 'las más discutidas',
      name: joinNames(names),
      detail:
        names.length > 1
          ? `${plural(count, 'momento', 'momentos')} cada una`
          : plural(count, 'momento', 'momentos'),
      rows: opinionRows(rows, year),
    });
  }
  if (opinions.bestReceived) {
    const { name, favor, mixed, against, rows } = opinions.bestReceived;
    cards.push({
      heading: 'la mejor recibida',
      name,
      detail: `${favor} ${STANCE.positiva.label}, ${mixed} ${STANCE.mixta.label}, ${against} ${STANCE.negativa.label}`,
      rows: opinionRows(rows, year),
    });
  }
  if (opinions.mostDivided) {
    const { name, mixed, total, rows } = opinions.mostDivided;
    cards.push({
      heading: 'la que más dividió',
      name,
      detail: `${mixed} ${STANCE.mixta.label} de ${total}`,
      rows: opinionRows(rows, year),
    });
  }
  screens.push({
    kind: 'opiniones',
    command: 'opiniones',
    title: '// opiniones',
    note: note(),
    hero: stat(opinions.count, 'opinión del grupo', 'opiniones del grupo'),
    stats: [stat(opinions.technologies, 'tecnología', 'tecnologías')],
    stance:
      opinions.count > 0
        ? {
            ariaLabel: byStance.map(({ value, label }) => `${value} ${label}`).join(', '),
            parts: byStance,
          }
        : null,
    cards,
    newThisYear: opinions.newThisYear.length > 0 ? opinions.newThisYear.join(', ') : null,
    legend:
      opinions.count > 0
        ? STANCES.map((s) => ({ label: STANCE[s].label, color: STANCE[s].color }))
        : [],
  });

  screens.push({
    kind: 'links',
    command: 'links',
    title: '// links',
    note: null,
    hero: stat(links.links, 'link compartido', 'links compartidos'),
    stats: [stat(links.sites, 'sitio', 'sitios'), stat(links.repos, 'repo', 'repos')],
    summary:
      links.conversations > 0
        ? {
            count: `${links.withLink} de ${links.conversations}`,
            rest: pluralWord(
              links.conversations,
              'conversación traía un link',
              'conversaciones traían un link',
            ),
          }
        : null,
    sites:
      links.topSites.length > 0
        ? {
            ariaLabel: `Links compartidos por sitio en ${year}`,
            bars: links.topSites.map(({ site, count }) => ({ label: site, value: count })),
          }
        : null,
    monthly: links.peak
      ? {
          ariaLabel: `Links compartidos por mes en ${year}`,
          values: links.byMonth,
          labels: links.byMonth.map((_, month) => monthLong(month).slice(0, 1)),
          peakIndex: links.peak.month,
          peakMonth: monthLong(links.peak.month),
        }
      : null,
  });

  screens.push({
    kind: 'consejos',
    command: 'consejos',
    title: '// consejos',
    note: note(),
    hero: stat(consejos.count, 'consejo', 'consejos'),
    stats: [stat(consejos.authors, 'autor', 'autores'), stat(consejos.days, 'día', 'días')],
    origin:
      input.handWritten > 0
        ? `salidos de conversaciones · + ${plural(input.handWritten, 'escrito a mano', 'escritos a mano')}`
        : 'salidos de conversaciones',
    ofTen:
      consejos.count > 0
        ? {
            value: consejos.outOfTen,
            label: 'conversaciones tuvieron algún consejo',
            boxes: [
              stat(consejos.conversationsUntilCutoff, 'conversación', 'conversaciones'),
              { value: consejos.withConsejo, label: 'con algún consejo' },
              stat(consejos.count, 'consejo', 'consejos'),
            ],
          }
        : null,
    fortunes: input.fortunes,
  });

  screens.push({
    kind: 'comunidad',
    command: 'comunidad',
    title: '// comunidad',
    note: note('consejos: '),
    hero: stat(accounts.newAccounts, 'cuenta nueva', 'cuentas nuevas'),
    stats: [
      { value: accounts.total, label: 'en total' },
      stat(accounts.provinces, 'provincia', 'provincias'),
    ],
    heading: 'la gente detrás del año',
    blocks: [
      {
        value: conversations.voices,
        label: pluralWord(
          conversations.voices,
          'voz en las conversaciones',
          'voces en las conversaciones',
        ),
        featured: true,
      },
      { value: consejos.authors, label: 'con algún consejo', featured: false },
      {
        value: talks.speakers,
        label: pluralWord(talks.speakers, 'dio una charla', 'dieron una charla'),
        featured: false,
      },
    ],
  });

  screens.push({
    kind: 'repo',
    command: 'repo',
    title: '// repo',
    note: null,
    hero: {
      value: repo.commits,
      label: `${pluralWord(repo.commits, 'commit', 'commits')} en ${year}`,
    },
    stats: [stat(repo.stars, 'estrella', 'estrellas'), stat(repo.forks, 'fork', 'forks')],
    weekly:
      repo.weekly.length > 0
        ? {
            ariaLabel: `Commits por semana en ${year}`,
            heading: `commits por semana · ${year}`,
            values: repo.weekly,
          }
        : null,
    rows: [
      { value: repo.commits, label: '// commits' },
      {
        value: repo.mergedPrs,
        label: pluralWord(repo.mergedPrs, '// PR mergeada', '// PRs mergeadas'),
      },
      {
        value: repo.contributors,
        label: pluralWord(repo.contributors, '// colaborador', '// colaboradores'),
      },
    ],
    codeLine:
      [repo.language, repo.lines ? `${repo.lines} líneas de código` : null]
        .filter(Boolean)
        .join(' · ') || null,
  });

  screens.push({
    kind: 'cierre',
    command: 'resumen',
    title: null,
    note: note('consejos y opiniones: '),
    year,
    name: 'programaConNosotros',
    theme: winner?.name ?? null,
    grid: [
      stat(events.count, 'evento organizado', 'eventos organizados'),
      stat(talks.count, 'charla', 'charlas'),
      stat(conversations.count, 'conversación', 'conversaciones'),
      stat(consejos.count, 'consejo', 'consejos'),
      stat(opinions.count, 'opinión', 'opiniones'),
      stat(links.links, 'link compartido', 'links compartidos'),
      stat(accounts.newAccounts, 'cuenta nueva', 'cuentas nuevas'),
      stat(conversations.voices, 'voz', 'voces'),
    ],
    site: 'programaconnosotros.com',
  });

  return screens;
};
