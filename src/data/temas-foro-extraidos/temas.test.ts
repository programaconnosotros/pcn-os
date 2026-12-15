import { shortHash } from '@/components/conversations/conversation-utils';
import { members } from '@/data/whatsapp-conversations/members';
import { isThirdPerson } from '@/lib/third-person';
import {
  EXTRACTED_TEMA_PREFIX,
  FORUM_CATEGORY_SLUGS,
  conversationOfTema,
  rawExtractedTemas,
} from '.';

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

  it('go in one of the forum’s categories', () => {
    const slugs: readonly string[] = FORUM_CATEGORY_SLUGS;
    expect(idsWhere(({ category }) => !slugs.includes(category))).toEqual([]);
  });

  it('are written in the member’s own voice, never in third person', () => {
    expect(idsWhere(({ title, content }) => isThirdPerson(`${title}\n${content}`))).toEqual([]);
  });
});
