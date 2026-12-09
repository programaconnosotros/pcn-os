// Helper for the `extraer-consejos-y-opiniones` skill. Two commands:
//
//   pending [--since YYYY-MM-DD]
//     Lists the conversations still to be read for consejos and opinions, with date, hash,
//     title and participants. By default, the ones dated after the last consejo. With --since,
//     the ones from that day on that have no consejo yet, naming the technologies that already
//     hold an opinion moment from each.
//
//   id <hash> <miembro>
//     Prints the id of the consejo that member gave in that conversation:
//     `auto-<hash>-<miembro>`.
//
// Run from the repo root:
//   pnpm exec tsx .claude/skills/extraer-consejos-y-opiniones/scripts/extraction.ts <cmd>

import { shortHash } from '@/components/conversations/conversation-utils';
import { EXTRACTED_ID_PREFIX, rawExtractedConsejos } from '@/data/consejos-extraidos';
import { rawTechnologyOpinions } from '@/data/opiniones-tecnologia';
import { conversations, type Conversation } from '@/data/whatsapp-conversations';
import { CONSEJO_TOPICS, MAX_CONSEJO_TOPICS } from '@/lib/consejos';

const PENDING_USAGE = 'pending [--since YYYY-MM-DD]';
const ID_USAGE = 'id <hash> <miembro>';

/** A mistake of whoever runs the script: reported as one line, without a stack trace. */
class CliError extends Error {}

// Consejos and opinions point at their conversation by date and title, not by hash.
type ConversationRef = Pick<Conversation, 'date' | 'title'>;

const refKey = ({ date, title }: ConversationRef) => `${date}\n${title}`;

// ---------------------------------------------------------------------------------------------
// pending

const isCalendarDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  // `2026-02-31` parses in some engines as March 3: only a date that survives the round trip.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const parseSince = (args: string[]): string | undefined => {
  if (args.length === 0) return undefined;
  const [flag, value, ...rest] = args;
  if (flag !== '--since' || rest.length > 0) throw new CliError(`uso: ${PENDING_USAGE}`);
  if (!value || !isCalendarDate(value)) {
    throw new CliError(`--since espera una fecha YYYY-MM-DD, llegó "${value ?? ''}"`);
  }
  return value;
};

const lastConsejoDate = (): string | undefined =>
  rawExtractedConsejos
    .map(({ date }) => date)
    .sort()
    .at(-1);

const conversationsWithConsejo = () => new Set(rawExtractedConsejos.map(refKey));

const byDate = (a: Conversation, b: Conversation) => a.date.localeCompare(b.date);

const pendingConversations = (since: string | undefined): Conversation[] => {
  if (since) {
    // `--since` is inclusive and may reach days already processed, so it skips what is done.
    const done = conversationsWithConsejo();
    return conversations
      .filter((conversation) => conversation.date >= since && !done.has(refKey(conversation)))
      .sort(byDate);
  }
  const last = lastConsejoDate();
  return conversations.filter(({ date }) => !last || date > last).sort(byDate);
};

/** Slugs of the technologies that already hold an opinion moment from this conversation. */
const technologiesWithMoment = (conversation: Conversation): string[] =>
  rawTechnologyOpinions
    .filter(({ opinions }) => opinions.some((opinion) => refKey(opinion) === refKey(conversation)))
    .map(({ slug }) => slug);

const printConversation = (conversation: Conversation) => {
  console.log(`${conversation.date}  ${shortHash(conversation)}  ${conversation.title}`);
  console.log(`  participantes: ${conversation.participants.join(', ') || '(ninguno)'}`);
  const covered = technologiesWithMoment(conversation);
  if (covered.length) console.log(`  opiniones ya cargadas (no duplicar): ${covered.join(', ')}`);
};

const printVocabulary = () => {
  const topics = Object.keys(CONSEJO_TOPICS).join(', ');
  const technologies = rawTechnologyOpinions.map(({ slug }) => slug).join(', ');
  console.log(`\ntemas válidos (hasta ${MAX_CONSEJO_TOPICS} por consejo): ${topics}`);
  console.log(`tecnologías con opiniones: ${technologies}`);
};

const pending = (args: string[]) => {
  const since = parseSince(args);
  const found = pendingConversations(since);
  const last = lastConsejoDate();

  console.log(`último consejo: ${last ?? '(ninguno)'}`);
  if (found.length === 0) {
    console.log('no hay conversaciones pendientes: no hay nada que cambiar');
    return;
  }
  const scope = since
    ? `desde ${since} y todavía sin consejo`
    : `posteriores a ${last ?? 'el principio'}`;
  const noun = found.length === 1 ? 'conversación' : 'conversaciones';
  console.log(`a procesar: ${found.length} ${noun}, ${scope}\n`);
  found.forEach(printConversation);
  printVocabulary();
};

// ---------------------------------------------------------------------------------------------
// id

// U+0300–U+036F: the combining accents left behind by the NFD decomposition.
const ACCENTS = /[̀-ͯ]/g;

/** `Facundo García Martoni` → `facundo-garcia-martoni`. */
const memberSlug = (member: string) =>
  member
    .normalize('NFD')
    .replace(ACCENTS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const consejoId = (conversation: Conversation, member: string) =>
  `${EXTRACTED_ID_PREFIX}${shortHash(conversation)}-${memberSlug(member)}`;

const conversationByHash = (hash: string): Conversation => {
  const conversation = conversations.find((candidate) => shortHash(candidate) === hash);
  if (!conversation) throw new CliError(`no hay ninguna conversación con hash ${hash}`);
  return conversation;
};

const assertParticipant = (conversation: Conversation, member: string) => {
  if (conversation.participants.includes(member)) return;
  const participants = conversation.participants.join(', ') || '(ninguno)';
  throw new CliError(
    `"${member}" no participa de "${conversation.title}". Participantes: ${participants}`,
  );
};

const assertUnused = (id: string) => {
  if (rawExtractedConsejos.some((consejo) => consejo.id === id)) {
    throw new CliError(`ya existe un consejo con id ${id}`);
  }
};

const id = (args: string[]) => {
  const [hash, ...nameParts] = args;
  const member = nameParts.join(' ');
  if (!hash || !member) throw new CliError(`uso: ${ID_USAGE}`);

  const conversation = conversationByHash(hash);
  assertParticipant(conversation, member);
  const consejo = consejoId(conversation, member);
  assertUnused(consejo);
  console.log(consejo);
};

// ---------------------------------------------------------------------------------------------

const COMMANDS: Record<string, (_args: string[]) => void> = { pending, id };

const main = ([command, ...args]: string[]) => {
  // Own keys only: `toString` and the like are inherited functions, not commands.
  if (!command || !Object.hasOwn(COMMANDS, command)) {
    throw new CliError(`comandos: ${PENDING_USAGE} | ${ID_USAGE}`);
  }
  COMMANDS[command](args);
};

try {
  main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof CliError)) throw error;
  console.error(`error: ${error.message}`);
  process.exit(1);
}
