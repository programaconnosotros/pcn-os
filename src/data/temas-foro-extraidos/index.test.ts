import { conversationHref, shortHash } from '@/components/conversations/conversation-utils';
import { conversations } from '@/data/whatsapp-conversations';
import { extractedTemas, findExtractedTema } from '.';

// The real module over a synthetic, valid entry: temas.json itself stays as published.
jest.mock('./temas.json', () => {
  const { conversations: all } = jest.requireActual('@/data/whatsapp-conversations');
  const { shortHash: hash } = jest.requireActual('@/components/conversations/conversation-utils');
  const [conversation] = all;
  return [
    {
      id: `auto-${hash(conversation)}`,
      member: 'Alguien',
      date: conversation.date,
      conversation: conversation.title,
      category: 'general',
      title: 'Un tema',
      content: 'Vengo probando algo.',
    },
    {
      id: 'auto-0000000',
      date: '1999-01-01',
      conversation: 'Una conversación que ya no existe',
      category: 'general',
      title: 'Huérfano',
      content: 'Texto.',
    },
  ];
});

describe('extractedTemas', () => {
  const [conversation] = conversations;

  it('resolves a thread to its conversation, with the link to it', () => {
    expect(findExtractedTema(`auto-${shortHash(conversation)}`)).toEqual({
      id: `auto-${shortHash(conversation)}`,
      member: 'Alguien',
      category: 'general',
      title: 'Un tema',
      content: 'Vengo probando algo.',
      conversation: {
        date: conversation.date,
        title: conversation.title,
        hash: shortHash(conversation),
        href: conversationHref(conversation),
      },
    });
  });

  it('leaves out a thread whose conversation can no longer be found', () => {
    expect(extractedTemas).toHaveLength(1);
    expect(findExtractedTema('auto-0000000')).toBeUndefined();
  });
});
