---
name: extraer-consejos-y-opiniones
description: Reads the /conversaciones summaries that were added after the last extracted consejo and turns them into new consejos for /consejos (advice in the voice of the member who gave it) and new moments on the technology opinion timelines of /conversaciones/opiniones (always about the group), appending to consejos.json and opiniones.json without touching existing entries, then validates and commits. Works only on the summaries already in the repo, never on a WhatsApp export. Use after new conversaciones were added, or when the user asks to extract, add or update consejos or technology opinions from the conversations.
argument-hint: '[--since YYYY-MM-DD]'
---

# Extraer consejos y opiniones de las conversaciones

The user only asks for the extraction. Which conversations are new, what counts as a consejo or
an opinion, how to write it and where it goes is decided here. Don't ask questions the steps
below already answer; ask only where a step says to (a new technology).

The source is the summaries in `src/data/whatsapp-conversations/YYYY-MM.json`. Never use the
WhatsApp export, even if it is at hand: a consejo or an opinion says nothing the public summary
doesn't.

Data this skill writes:

- `src/data/consejos-extraidos/consejos.json`: one array of consejos, newest first. Shown on
  `/consejos` as if the member had published them.
- `src/data/opiniones-tecnologia/opiniones.json`: one entry per technology, each with a
  `summary` and its `opinions` (moments), oldest first. Shown on `/conversaciones/opiniones`.

Both point at their conversation by its exact `date` and `title`: copy them character by
character from the month file, or the entry is orphaned and the tests fail.

Helper script (run from the repo root):

```bash
pnpm exec tsx .claude/skills/extraer-consejos-y-opiniones/scripts/extraction.ts <pending|id>
```

## 1. List the pending conversations

```bash
pnpm exec tsx .claude/skills/extraer-consejos-y-opiniones/scripts/extraction.ts pending
```

It prints the conversations dated after the last consejo, each with date, hash, title and
participants, and then the valid topics and the technologies that already have a timeline.

With `--since YYYY-MM-DD` (passed by the user, e.g. for an event loaded late with an old date)
it lists the conversations from that day on that have no consejo yet. Some of those were
already read in an earlier run and gave no consejo: judge them again by the same rules, without
lowering the bar. When a conversation already has opinion moments, the line
`opiniones ya cargadas (no duplicar)` names those technologies: don't add another moment from
that conversation to them.

If it prints `no hay conversaciones pendientes`, tell the user and stop. Change nothing.

## 2. Read the summaries

Read the `summary` of every pending conversation in its month file. Everything below comes
from that text and from the participants the script printed. Extract consejos (section 3) and
opinions (section 4) in the same pass, then apply section 5 to each one before writing.

## 3. Consejos

A consejo is advice a member gave in the conversation that still helps someone who never read
it: a practice, a warning, a way of choosing, something learned the hard way. News, a bare link,
a question or a plain opinion about a product is not a consejo. Recommending a resource and
saying what it is for is one ("usá X como fuente de inspiración").

```json
{
  "id": "auto-0005af0-leonel-perez",
  "member": "Leonel Pérez",
  "date": "2026-12-03",
  "title": "Cuánto rinde el plan de 100 USD de Claude y cuándo usar Opus 5.5 o Fable 5.2",
  "content": "Para que te alcance el plan de 100 USD de Claude, no pases del 20% del límite semanal por día: yo me manejo bien así. Y no confundas el límite de sesión con el semanal.",
  "tags": ["ia", "productividad"]
}
```

- **member:** the person who gave the advice, spelled exactly as in
  `src/data/whatsapp-conversations/members.ts`. They must be one of the participants the
  script printed for that conversation. If the summary attributes the advice to "un miembro de
  la comunidad" or to someone who isn't in `members.ts`, there is no consejo: don't add members
  here.
- **id:** never write it by hand: get it from the script, which also refuses a member who
  isn't a participant and an id that already exists (one consejo per member per conversation):
  ```bash
  pnpm exec tsx .claude/skills/extraer-consejos-y-opiniones/scripts/extraction.ts id <hash> <miembro>
  ```
- **date, title:** the conversation's, copied exactly.
- **content:** the member's own voice, as if they had published it. First person for what they
  did ("me funcionó", "yo uso"), or addressing the reader in rioplatense voseo ("usá", "medí",
  "no confundas"). Never third person about the author ("le funcionó", "en su caso", "probó"):
  the test suite rejects it. Standalone: it has to make sense without the conversation. Keep
  the concrete facts the summary gives (tool, version, number) and say nothing the summary
  doesn't. A suggestion is not a habit: if the summary says the member suggested or would do
  something, write it as a suggestion ("yo usaría", "probá"); never as something they do ("uso",
  "hago") unless the summary says so. No emojis, no names of other members.
- **tags:** only keys of `CONSEJO_TOPICS` (`src/lib/consejos.ts`; the script prints them), at
  most `MAX_CONSEJO_TOPICS`. If no existing topic fits well, use the closest ones and note the
  missing topic for the final report. Never invent a tag. Tag what the consejo itself says, not
  the topic of the conversation it came from: advice about testing given in a chat about AI is
  `testing`, not `ia`.

What the current data looks like, as a guide and not as limits:

- **Length of `content`:** 67 to 303 characters; most between 120 and 250, median 185. One to
  three sentences.
- **Tags per consejo:** 1 to 3, usually 2.
- **Consejos per conversation:** not every conversation gives one. Those that do give one to
  four, which is the most so far. Several consejos from one conversation come from different
  members.

## 4. Opinions

An opinion moment records how the group felt about a technology in one conversation. It goes
in the `opinions` of that technology in `opiniones.json`.

```json
{
  "date": "2026-02-15",
  "title": "Claude Code: modo plan con Shift+Tab y estrategia Opus para planificación",
  "stance": "positiva",
  "text": "El grupo se entusiasmó al descubrir el modo plan y la estrategia de planificar con Opus y ejecutar con Sonnet."
}
```

- **Always about the group, never a member.** Write "el grupo", "la comunidad", "varios",
  "algunos", "los que lo probaron". No member's name may appear: the test suite checks every
  name in `members.ts`.
- **stance:** `positiva`, `negativa` or `mixta`. Use `mixta` when the conversation holds both
  praise and complaints, or when positions were split. The stance comes from what the summary
  says in that conversation, not from the technology's general reputation: if the conversation
  only warns or complains, it is `negativa`, even when the group likes the technology elsewhere.
- **text:** Spanish, past tense, one sentence saying what the group thought and why. In the
  current data it runs 63 to 180 characters, mostly 85 to 145.
- **date, title:** the conversation's, copied exactly.
- Add a moment only when the conversation shows a real position on the technology (enthusiasm,
  disappointment, a comparison that favours or sinks it). A passing mention is not a moment.
  A conversation usually feeds one technology, sometimes two or three, and never the same
  technology twice.
- **Don't touch `summary`** of a technology that already exists, even if the new moments shift
  the picture. If you think one has gone stale, say so in the final report.

### New technologies

When a technology with no timeline gathers at least 3 moments in the conversations of this run
(the minimum the tests require), propose it to the user before writing it: its name, slug and
the moments you would add. Add it only if they confirm. Without confirmation, don't add it and
mention it in the final report.

A confirmed technology goes at the end of the array:

```json
{
  "slug": "google-stitch",
  "name": "Google Stitch",
  "summary": "…",
  "opinions": []
}
```

The example shows the shape only: `opinions` holds the three or more moments from this run, and
`summary` is written as described below.

`slug` is lowercase kebab-case and unique. `summary` is one sentence on how the group's view of
it moved across its moments, about the group like every other text here (the existing ones run
116 to 222 characters).

## 5. Privacy — never publish

Both pages are public. The summaries were already written under section 5 ("Privacy — never
publish") of `.claude/skills/agregar-conversaciones/SKILL.md`: read that section and apply the
same criteria again, because a consejo isolates one person's words and can expose what a long
summary diluted.

One more rule for consejos: never expose how a member's infrastructure or server is set up
(hosts, providers and ports, network layout, what runs where, how access or backups work).
Rewrite it as general advice with those specifics removed, or leave it out.

When in doubt, leave it out and mention it in the final report in general terms.

## 6. Write the data

Never edit, move or reorder an entry that was already there. Every change is an insertion.

Before writing, check that both files are clean (`git status --short` on the two JSON shows
nothing): step 4 only means something if they start unchanged. If they aren't clean, stop and
tell the user.

1. `consejos.json`: insert the new consejos so the array stays newest first. On a default run
   they are all newer than the existing ones, so they go at the top, newest conversation first.
   On a `--since` run, each goes after the existing entries of its own date. Keep the consejos
   of one conversation together. Conversations of the same date go in the order `pending`
   listed them.
2. `opiniones.json`: insert each moment in its technology's `opinions` where its date belongs,
   oldest first (at the end on a default run). A confirmed new technology goes last in the
   array.
3. Validate, and fix until everything passes. Don't go on while a test fails:
   ```bash
   pnpm exec prettier --write src/data/consejos-extraidos/consejos.json src/data/opiniones-tecnologia/opiniones.json
   pnpm exec jest src/lib/consejos.test.ts src/data/consejos-extraidos src/data/opiniones-tecnologia
   ```
   The tests check that every entry points at an existing conversation, that each consejo's
   member took part in it, unique ids, known topics and their maximum, the newest-first order,
   the first-person voice, at least three moments per technology, valid stances and that no
   opinion names a member.
4. Check that nothing existing changed: `git diff --numstat` on the two files must show `0`
   deleted lines.
5. If the dev server is running, open `/consejos` and `/conversaciones/opiniones` and check the
   new entries show up and link to their conversation.

## 7. Commit and report

Stage only the two JSON files and commit with Conventional Commits, following the repo's commit
attribution rules:

```bash
git add src/data/consejos-extraidos/consejos.json src/data/opiniones-tecnologia/opiniones.json
```

```
feat(consejos): add consejos and technology opinions from <mes inicio>–<mes fin> <año> conversations

Add <N> consejos by <M> members and <K> opinion moments across <T> technologies, taken from
the <C> conversation summaries dated after <fecha>. Existing entries and technology summaries
are unchanged.
```

Don't push. Report to the user:

- conversations read, consejos added and by how many members, opinion moments added per
  technology;
- technologies proposed, and whether each was added or left out for lack of confirmation;
- topics that seemed to be missing from `CONSEJO_TOPICS`;
- technology summaries that may have gone stale;
- what was softened or left out for privacy, in general terms.
