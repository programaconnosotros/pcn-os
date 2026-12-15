---
name: generar-temas-foro
description: Reads the /conversaciones summaries and turns the ones worth it into forum threads for /foro. Picks the conversations that invite people to keep talking, writes each one in first person, in the voice of the member who started it (or with no member when the summary doesn't say who), appends them to src/data/temas-foro-extraidos/temas.json without touching existing entries, generates the data migration that publishes them and makes a single commit. By default it reads the conversations after the last thread; with --since, from that day on. Skips the conversations that already have a thread. Works only on the summaries already in the repo, never on a WhatsApp export. Use when the user asks to generate, propose or add forum threads from the conversations.
argument-hint: '[--since YYYY-MM-DD]'
---

# Generar temas para el foro desde las conversaciones

The user passes a day at most. Which conversations are worth a thread, who its author is, how it
is written and which category it gets is decided here. Don't ask questions the steps below
already answer.

It reads the summaries, shows the proposed threads, appends them to
`src/data/temas-foro-extraidos/temas.json`, generates the Prisma migration that inserts them into
the forum and commits both. It writes nothing else, and it doesn't apply the migration: the
threads show on `/foro` once the migration runs, each one as the user linked to its member on
`/vinculos`, or as "Miembro de la comunidad" when it has no member or the member has no link.

Helper script (run from the repo root):

```bash
pnpm exec tsx .claude/skills/generar-temas-foro/scripts/temas.ts <pending|only-appended|migration>
```

## Before you start

The data this skill reads and the data it commits have to be clean. Run from the repo root:

```bash
git status --short --untracked-files=all -- src/data/whatsapp-conversations/ src/data/temas-foro-extraidos/temas.json 'prisma/migrations/*_forum_extracted_posts/*'
```

It must print nothing. If it prints something, stop and tell the user what is uncommitted:

- In `src/data/whatsapp-conversations/`: this run would commit threads for conversations or
  members that are not in the repo. Summaries and members are committed by
  `extraer-generar-contenido`, never by this skill. A WhatsApp export left there (a `.txt` or a
  `.zip`) is never committed: it has to be moved out of the repository.
- `temas.json` or a migration: this run would commit threads or a migration it did not make.
  What a run of this skill that did not finish left behind is discarded, not committed: the next
  run writes it again.

When `extraer-generar-contenido` runs this skill, its own check already covered these paths:
skip this one.

## 1. List the pending conversations

The only source is the `summary` of the entries in `src/data/whatsapp-conversations/YYYY-MM.json`.
Each entry is `{ "title", "date", "summary" }`, sometimes with `"links"` or `"eventId"`. Never use
the WhatsApp export, even if it is at hand: a thread says nothing the public summary doesn't. The
`links` of the entry are used only as "Links" in step 5 says.

```bash
pnpm exec tsx .claude/skills/generar-temas-foro/scripts/temas.ts pending
pnpm exec tsx .claude/skills/generar-temas-foro/scripts/temas.ts pending --since <YYYY-MM-DD>
```

- Without `--since` it lists the conversations dated after the last thread in `temas.json`. When
  there is no thread yet, it lists them all, from the first conversation.
- With `--since` (passed by the user) it lists the conversations from that day on, that day
  included. If threads come out of it, later runs without `--since` start after them: pending
  conversations from before that day are listed only with an earlier `--since`. Say so in the
  report.

A conversation that already has a thread is never listed: a conversation gets one thread at
most. Each conversation listed carries its date, hash and title, the id its thread would take
and its participants.

If the script rejects the `--since` value, show its message to the user with an example
(`/generar-temas-foro --since 2026-12-01`) and stop, without reading anything.

If it prints `no hay conversaciones pendientes`, there is nothing to do: go on to the report of
step 10. Don't commit. When `extraer-generar-contenido` runs this skill, first make the check of
its step 12: a conversation added in that run may be missing from this listing.

Some of the listed conversations were read in an earlier run and got no thread: judge them again
by the same rules, without lowering the bar.

## 2. Read the summaries

Read the `summary` and the `links` of every listed conversation in its month file, and only of
those. Everything below comes from that text; the links only add the address of something the
summary already says was shared.

When the listing spans several months (the first run reads every conversation there is), work
through it one month at a time, oldest first: read that month's summaries, decide its threads
with steps 3 to 8, note its counts for the report, and only then go on to the next month. Nothing
is written until every month has been read (step 9).

If your agent can launch subagents, you may give each month to one instead, handing it its
conversations, the whole of steps 3 to 8 verbatim, and step 5 ("Privacy — never publish") and the
voice rules of step 9 of `.claude/skills/extraer-generar-contenido/SKILL.md` (the ones step 5 of
this skill names), and asking it for its proposed threads and its count of discarded
conversations by reason. That only changes who reads: the bar of step 3,
the rules of steps 4 to 8 and the report of step 10 are the same either way, and you read every
returned thread against its summary yourself before showing anything. You own the result.

## 3. What is worth a thread

Propose a thread only for a conversation that invites people to keep talking:

- an open question,
- a debate,
- a comparison,
- an experience others can add their own to.

Discard what is already closed (a question that got its answer), logistics, jokes and news with
no discussion around it.

It is your call. As a guide: few, close to 1 of every 10 conversations read. Don't lower the bar
to reach a number, and proposing none is a valid result.

## 4. Author

The author is the member who started the conversation according to the summary: the person it
says raised the question, the idea or the experience that opened it. Write the name exactly as
the `name` in `src/data/whatsapp-conversations/members.ts`, also when the summary uses one of
their `aliases`.

If the summary doesn't say who started the conversation, says it was "un miembro de la
comunidad" (or "un miembro", "otro miembro"), or names someone who isn't in `members.ts`, the
thread is written all the same, with no member: leave `member` out of its entry. The forum shows
it as "Miembro de la comunidad".

Never hand the thread to another participant, and never add members to `members.ts`.

## 5. Text

The thread reads as if the person who started the conversation had written it on the forum, also
when it has no member.

- First person, in rioplatense Spanish ("vengo probando", "me funcionó").
- Only what the summary attributes to whoever started the conversation. Nothing that other
  people said: not their answers, not their positions, not where the conversation landed.
- Never "fulano dijo", never third person about the author ("le funcionó", "en su caso",
  "probó"): the test suite rejects it.
- No member's name, the author's own included: the forum already shows who wrote the thread.
- Plain prose, in paragraphs: no Markdown (no bold, italics, code, lists, headings or quotes), no
  emojis, and every accent written as one character. No `` ` ``, `*`, `_`, `>` or `#` anywhere,
  not even inside a word ("C#" is written "C sharp"): the description of the thread would drop
  them. No "://" or "www." outside a link. What can't be said without them is reworded.
- The text doesn't close with a question or an invitation to the reader that the summary
  doesn't attribute to the author. It ends where what the author said ends. A question goes in
  only if the summary says the author asked it.
- Standalone: it has to make sense to someone who never read the conversation.
- The voice rules of step 9 of `.claude/skills/extraer-generar-contenido/SKILL.md` apply: a
  suggestion is not a habit, keep the concrete facts the summary gives and add nothing the
  summary doesn't say.

**Links.** A thread carries a link only when both are true:

- it is in the `links` of its conversation, and
- it is what the summary says whoever started the conversation shared.

The `links` don't say who shared each one: match every link, on its own, with what the summary
attributes to the author. Never a link another participant shared, and never one you looked up,
completed, shortened or made up. When in doubt about whose it is, it doesn't go in. Copy it
character by character and write it bare, with its `https://`: the forum makes it a link on its
own. Never as `[text](url)`. A link with `` ` ``, `*`, `_`, `>` or `#` doesn't go in: the
description of the thread would show it changed. Neither does one the forum would publish cut
short: with a `)`, `]`, `'`, `"`, `<` or `>` in it, or ending in `.`, `,`, `;`, `:`, `!` or `?`.

When the link of what the author shared doesn't go in (the conversation doesn't have it, or it
isn't clear that it is theirs), the thread doesn't mention what was shared: no "les comparto", no
"leí una publicación que…", no other phrase that stands in for it. Write the thread only with the
rest of what the summary attributes to the author. If it can't be understood that way, there is
no thread.

When the summary attributes too little to whoever started the conversation to write a thread
that stands alone, there is no thread: count it as not worth one.

## 6. Title

Short: the author's question or idea, in Spanish, sentence case, no final period. First person
or impersonal, never third person about the author. In one line, with no links.

The forum's own limits apply, and the tests check them: a title of 5 to 140 characters and a
text of 20 to 20,000.

## 7. Category

One of the forum's category slugs (the script prints them):

- `general`: community talk that fits nowhere else,
- `ayuda`: questions about code, errors and tools,
- `carrera`: first job, interviews, growing in the field, remote work,
- `proyectos`: showing what you are building and asking for feedback,
- `recursos`: courses, books, articles and talks worth it,
- `off-topic`: everything else.

Never invent a category.

## 8. Privacy

Apply step 5 ("Privacy — never publish") of `.claude/skills/extraer-generar-contenido/SKILL.md`
to every proposed thread: read it there before writing. All of it: its rule about how a member's
infrastructure or server is set up is worded for consejos and covers threads just the same. A
thread isolates one person's words under their name and can expose what a long summary diluted.
When in doubt, there is no thread.

## 9. Show, write and generate the migration

1. Show the proposed threads in the conversation before writing anything, in the order of the
   listing:

   ```
   Conversación: <date> · <title>
   Autor: <member, or "sin miembro">
   Categoría: <slug>
   Título: <thread title>

   <thread text>
   ```

   Then go on without waiting for an answer. If no thread is proposed, write nothing: go on to
   the report of step 10. Don't commit.

2. Append the proposed threads at the end of `src/data/temas-foro-extraidos/temas.json`, in the
   order of the listing. Never edit, move or reorder an entry that was already there.

   ```json
   {
     "id": "auto-<hash>",
     "member": "<the author, as written in members.ts>",
     "date": "<the date of the conversation>",
     "conversation": "<the title of the conversation>",
     "category": "<a category of step 7>",
     "title": "<the title of step 6>",
     "content": "<the text of step 5>"
   }
   ```

   The example shows the shape only.
   - **id:** the one `pending` printed for that conversation. Never write it by hand.
   - **member:** the author of step 4. With no author the key is absent: not `null`, not an
     empty string, not "Miembro de la comunidad".
   - **date, conversation:** the conversation's `date` and `title`, copied character by
     character from the month file, or the thread is orphaned and the tests fail.
   - **category, title, content:** those of steps 5 to 7. `content` is plain text: separate
     paragraphs with a blank line (`\n\n`).

3. Validate, and fix until everything passes. Don't go on while a test fails: the migration is
   generated only from threads that pass.

   ```bash
   pnpm exec prettier --write src/data/temas-foro-extraidos/temas.json
   pnpm exec jest src/data/temas-foro-extraidos src/lib/third-person.test.ts src/lib/community-name.test.ts
   pnpm exec tsx .claude/skills/generar-temas-foro/scripts/temas.ts only-appended
   ```

   The tests check that every thread points at an existing conversation, that its id is that
   conversation's hash, unique ids, a member of `members.ts` when it names one, who took part in
   that conversation, a title in one line, a title and a text the forum shows as written (plain
   paragraphs with no blank space at the start or the end: no Markdown, no `` ` ``, `*`, `_`, `>` or
   `#`, no emojis or other characters out of ordinary prose, no "://" or "www." outside a link), no
   member named in either, the author included (any member by full name or alias in any case, or by
   any word of three letters or more of their name that starts with a capital, also at the start of
   a longer word), no links in the title and none in the text that isn't in the `links` of its
   conversation, a valid category, the forum's limits for title and text, the first-person voice,
   and the community's name written as programaConNosotros wherever it appears. They can't tell who
   shared a link: that is yours to check against the summary (step 5). `only-appended` compares the
   file with the last commit and fails if a thread that was already there changed, moved or is gone.

   These rules are strict on purpose and reject some texts by mistake: a sentence in first person
   the voice test takes as third, a word that starts like a word of a member's name ("Federal",
   "Grande" or "Leo" opening a sentence), "http://" named as a prefix. Reword the text, then show
   each reworded thread again, whole, and go on without waiting for an answer: nothing goes into the
   migration (9.4) that wasn't shown. Don't touch `src/lib/third-person.ts` or
   `src/data/temas-foro-extraidos/text-rules.ts` in a run of this skill: mention it in the report.

4. Generate the migration:

   ```bash
   pnpm exec tsx .claude/skills/generar-temas-foro/scripts/temas.ts migration
   ```

   It writes a new migration in `prisma/migrations` with the threads of `temas.json` that no
   migration it generated before holds, and prints its path. The script writes the SQL and
   escapes the texts: never write or edit that SQL by hand, and never write a migration for the
   threads any other way. To add, change or remove a thread of this run, fix `temas.json`, delete
   the whole folder of the migration this run generated
   (`prisma/migrations/<timestamp>_forum_extracted_posts/`, not only its `migration.sql`) and run
   the command again: a run commits a single migration. It stops if a migration not committed
   yet doesn't hold exactly the threads `temas.json` has for it.

5. Commit (a run on its own only; see "Called from `extraer-generar-contenido`" below). A single
   commit per run, with a title only and no body, holding `temas.json` and the migration this run
   generated, following the repo's commit attribution rules:

   ```bash
   git add -- src/data/temas-foro-extraidos/temas.json <path of the migration.sql the script printed>
   git commit -m "feat(foro): add <N> forum threads from <período>" -- src/data/temas-foro-extraidos/temas.json <the same migration.sql>
   ```

   Passing the paths to `git commit` keeps anything else that was already staged out of the
   commit. `<N>` is the number of threads added; with one, `add 1 forum thread`. `<período>` is
   the months of the conversations those threads belong to, written as in the repo's data
   history: `December 2026` for one month, `October–December 2026` for a range. With no new
   thread there is no migration and no commit. Don't push.

## 10. Report

Close with a summary:

- conversations read, and how many the listing skipped because they already had a thread,
- threads added to `temas.json`, and how many of them have no member,
- how many conversations were discarded, by general reason: not worth a thread, privacy,
- the texts a test rejected by mistake (a sentence in first person, a word of a name that is
  also another word), and how each was reworded,
- the migration that was generated, by its path, and the commit (or that there was none).

Each discarded conversation counts once, under the first reason that ruled it out. Give only the
counts for what privacy left out, in general terms: never quote or describe private content.

## Called from `extraer-generar-contenido`

That skill runs this one when it finishes its own extraction, before its commit. Then:

- Skip "Before you start".
- Run steps 1 to 9.4 as written, with no `--since` unless that skill passes one. Its step 12
  says when: the listing has to hold every conversation added in its run, also when the first
  listing said there was nothing pending.
- Don't commit (step 9.5): `temas.json` and the migration go in that skill's single commit.
- Hand the report of step 10 back to it, with the number of threads added, their months and the
  path of the migration.
