import { shortHash } from '@/components/conversations/conversation-utils';
import { members } from '@/data/whatsapp-conversations/members';
import { plainText } from '@/lib/markdown';
import { isThirdPersonTema } from '@/lib/third-person';
import { forumPostSchema } from '@/schemas/forum-schema';
import {
  EXTRACTED_TEMA_PREFIX,
  FORUM_CATEGORY_SLUGS,
  conversationOfTema,
  rawExtractedTemas,
} from '.';
import { textProblems } from './text-rules';

// The threads are published on /foro under the member's name: each one has to point at a real
// conversation and a real member, and speak in first person (see src/lib/third-person.ts).

const idsWhere = (fails: (_tema: (typeof rawExtractedTemas)[number]) => boolean) =>
  rawExtractedTemas.filter(fails).map(({ id }) => id);

describe('extracted forum threads', () => {
  it('point at an existing conversation, by its exact date and title', () => {
    expect(idsWhere((tema) => !conversationOfTema(tema))).toEqual([]);
  });

  it('take their id from the hash of their conversation', () => {
    const offenders = idsWhere((tema) => {
      const conversation = conversationOfTema(tema);
      return !conversation || tema.id !== `${EXTRACTED_TEMA_PREFIX}${shortHash(conversation)}`;
    });
    expect(offenders).toEqual([]);
  });

  it('have unique ids: one thread per conversation', () => {
    const ids = rawExtractedTemas.map(({ id }) => id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('name a member of members.ts, spelled exactly, when they name one', () => {
    const names = new Set(members.map(({ name }) => name));
    expect(idsWhere(({ member }) => member !== undefined && !names.has(member))).toEqual([]);
  });

  it('name a member who took part in their conversation', () => {
    const offenders = idsWhere(
      (tema) =>
        tema.member !== undefined && !conversationOfTema(tema)?.participants.includes(tema.member),
    );
    expect(offenders).toEqual([]);
  });

  // Each field on its own: joined, the end of the title and the start of the text could make up
  // a name neither of them has. Whose link it is can't be checked here, only that the conversation
  // has it: that the author is the one who shared it is up to whoever writes the thread (step 5 of
  // the skill).
  it('have a plain title and text, with no member named and no link but their conversation’s', () => {
    const offenders = rawExtractedTemas.flatMap(({ id, title, content, ...tema }) => {
      const links = conversationOfTema(tema)?.links;
      return [
        // The page shows a title in one line: a line break in it would not show as written.
        ...(title.includes('\n') ? ['tiene un salto de línea en el título'] : []),
        ...textProblems({ text: title }),
        ...textProblems({ text: content, links }),
      ].map((problem) => `${id}: ${problem}`);
    });
    expect(offenders).toEqual([]);
  });

  it('go in one of the forum’s categories', () => {
    const slugs: readonly string[] = FORUM_CATEGORY_SLUGS;
    expect(idsWhere(({ category }) => !slugs.includes(category))).toEqual([]);
  });

  // The migration inserts them by SQL, past the form's validation: a thread over the limits
  // could never be edited on /foro without shortening it first.
  it('fit the limits the forum sets for a title and a text', () => {
    const { title, content } = forumPostSchema.shape;
    const offenders = idsWhere(
      (tema) => !title.safeParse(tema.title).success || !content.safeParse(tema.content).success,
    );
    expect(offenders).toEqual([]);
  });

  it('are written in the member’s own voice, never in third person', () => {
    // Each on its own: a title has no final period, and joined to the text its words would
    // count as part of the first sentence (see the indefinite subject in third-person.ts). The
    // text also as its description shows it: see the top of text-rules.ts.
    expect(
      idsWhere(({ title, content }) =>
        [title, content, plainText(content)].some(isThirdPersonTema),
      ),
    ).toEqual([]);
  });
});
