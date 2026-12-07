import {
  EXTRACTED_ID_PREFIX,
  extractedConsejos,
  findExtractedConsejo,
  rawExtractedConsejos,
} from '@/data/consejos-extraidos';
import { conversations } from '@/data/whatsapp-conversations';
import { members } from '@/data/whatsapp-conversations/members';
import {
  CONSEJO_TOPICS,
  DEFAULT_CONSEJO_FILTERS,
  MAX_CONSEJO_TOPICS,
  authorKey,
  consejoTopics,
  toTopicSlug,
  filterConsejos,
  fromAdvice,
  fromExtracted,
  sortByNewest,
  type Consejo,
} from './consejos';

const published = (overrides: Partial<Consejo>): Consejo => ({
  id: 'a',
  content: 'Medí antes de optimizar.',
  createdAt: '2026-01-01T00:00:00.000Z',
  author: { id: 'user-1', name: 'Ana López', image: null },
  likes: [],
  commentCount: 0,
  tags: [],
  source: null,
  ...overrides,
});

describe('consejoTopics', () => {
  it('uses the tags of extracted consejos', () => {
    expect(
      consejoTopics({ content: 'Aprendé inglés', tags: ['carrera'], source: { title: 'x' } }),
    ).toEqual(['carrera']);
  });

  it('adds the inferred topics to the categories an author picked', () => {
    expect(consejoTopics({ content: 'Practicá inglés', tags: ['mi-tema', 'ingles'] })).toEqual([
      'mi-tema',
      'ingles',
      'aprendizaje',
    ]);
  });

  it('infers topics from word starts, without accents', () => {
    expect(consejoTopics({ content: 'Practicá inglés todos los días', tags: [] })).toEqual(
      expect.arrayContaining(['aprendizaje', 'ingles']),
    );
    // "ia" only as a word, not inside "experiencia".
    expect(consejoTopics({ content: 'La experiencia suma', tags: [] })).not.toContain('ia');
  });
});

describe('toTopicSlug', () => {
  it('turns a typed category into a short slug', () => {
    expect(toTopicSlug('  Bases de Datos! ')).toBe('bases-de-datos');
    expect(toTopicSlug('Diseño UX')).toBe('diseno-ux');
    expect(toTopicSlug('una categoría larguísima de verdad')).toBe('una-categoria-larguisima');
    expect(toTopicSlug('¿?')).toBe('');
  });
});

describe('filterConsejos', () => {
  const a = published({ id: 'a', likes: [{ userId: 'x' }], createdAt: '2026-01-01' });
  const b = published({
    id: 'b',
    content: 'Usá rebase con cuidado',
    author: { id: null, name: 'Ariel Basabe', image: null },
    createdAt: '2026-02-01',
    tags: ['herramientas'],
    source: { title: 'Merge vs rebase', date: '2026-02-01', hash: 'abc1234', href: '/x' },
    likes: [],
  });
  const c = published({ id: 'c', commentCount: 4, createdAt: '2025-12-01' });
  const all = [a, b, c];
  const ids = (filters: Partial<typeof DEFAULT_CONSEJO_FILTERS>, viewerId?: string | null) =>
    filterConsejos(all, { ...DEFAULT_CONSEJO_FILTERS, ...filters }, viewerId).map(({ id }) => id);

  it('lists everything newest first by default', () => {
    expect(ids({})).toEqual(['b', 'a', 'c']);
  });

  it('searches text, author and source without accents', () => {
    expect(ids({ query: 'medi' })).toEqual(['a', 'c']);
    expect(ids({ query: 'basabe' })).toEqual(['b']);
    expect(ids({ query: 'merge vs' })).toEqual(['b']);
  });

  it('filters by origin, author and topic', () => {
    expect(ids({ origin: 'auto' })).toEqual(['b']);
    expect(ids({ origin: 'manual' })).toEqual(['a', 'c']);
    expect(ids({ author: authorKey(b) })).toEqual(['b']);
    expect(ids({ topic: 'herramientas' })).toEqual(['b']);
  });

  it('keeps only the ones the viewer liked', () => {
    expect(ids({ liked: true }, 'x')).toEqual(['a']);
    expect(ids({ liked: true }, 'y')).toEqual([]);
    expect(ids({ liked: true })).toEqual([]);
    expect(ids({ liked: false }, 'x')).toEqual(['b', 'a', 'c']);
  });

  it('sorts by likes, comments or oldest', () => {
    expect(ids({ sort: 'likes' })[0]).toBe('a');
    expect(ids({ sort: 'comentados' })[0]).toBe('c');
    expect(ids({ sort: 'antiguos' })).toEqual(['c', 'a', 'b']);
  });
});

describe('extracted consejos data', () => {
  it('points every consejo at an existing conversation', () => {
    expect(extractedConsejos).toHaveLength(rawExtractedConsejos.length);
  });

  it('attributes every consejo to a member who took part in that conversation', () => {
    const names = new Set(members.map(({ name }) => name));
    for (const consejo of rawExtractedConsejos) {
      expect(names.has(consejo.member)).toBe(true);
      const conversation = conversations.find(
        ({ date, title }) => date === consejo.date && title === consejo.title,
      );
      expect(conversation?.participants).toContain(consejo.member);
    }
  });

  it('uses unique, prefixed ids', () => {
    const ids = rawExtractedConsejos.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.startsWith(EXTRACTED_ID_PREFIX)).toBe(true);
  });

  it('tags every consejo with topics from CONSEJO_TOPICS only', () => {
    const topics = new Set(Object.keys(CONSEJO_TOPICS));
    const offenders = rawExtractedConsejos
      .filter(({ tags }) => tags.some((tag) => !topics.has(tag)))
      .map(({ id }) => id);
    expect(offenders).toEqual([]);
  });

  it('gives no consejo more than MAX_CONSEJO_TOPICS topics', () => {
    const offenders = rawExtractedConsejos
      .filter(({ tags }) => tags.length > MAX_CONSEJO_TOPICS)
      .map(({ id }) => id);
    expect(offenders).toEqual([]);
  });

  it('lists the consejos newest first', () => {
    const dates = rawExtractedConsejos.map(({ date }) => date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('finds extracted consejos by id only', () => {
    const [first] = extractedConsejos;
    expect(findExtractedConsejo(first.id)).toBe(first);
    expect(findExtractedConsejo('cmabc123')).toBeUndefined();
  });
});

describe('fromExtracted', () => {
  const [consejo] = extractedConsejos;

  it('keeps the WhatsApp name when nobody linked a profile', () => {
    const result = fromExtracted(consejo, {});
    expect(result.author).toEqual({ id: null, name: consejo.member, image: null });
    expect(result.likes).toEqual([]);
    expect(result.commentCount).toBe(0);
    expect(result.source).toMatchObject({ href: consejo.conversation.href });
    expect(result.source?.href).toMatch(/^\/conversaciones\?c=[0-9a-f]{7}$/);
  });

  it('carries the likes and comments it got on the site', () => {
    const activity = { likes: [{ userId: 'u1' }], commentCount: 2 };
    expect(fromExtracted(consejo, {}, activity)).toMatchObject(activity);
  });

  it('attributes it to the linked platform user', () => {
    const user = { id: 'user-1', name: 'Alguien', image: null };
    expect(fromExtracted(consejo, { [consejo.member]: user }).author).toEqual(user);
  });
});

describe('fromAdvice', () => {
  it('maps a published consejo', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const result = fromAdvice({
      id: 'a1',
      content: 'Medí antes de optimizar.',
      authorId: 'user-1',
      tags: ['rendimiento'],
      createdAt,
      updatedAt: createdAt,
      author: { id: 'user-1', name: 'Alguien', image: null },
      likes: [{ userId: 'user-2' }],
      _count: { comments: 3 },
    });
    expect(result).toMatchObject({
      id: 'a1',
      createdAt: createdAt.toISOString(),
      likes: [{ userId: 'user-2' }],
      commentCount: 3,
      tags: ['rendimiento'],
      source: null,
    });
  });
});

describe('sortByNewest', () => {
  it('orders by date, newest first', () => {
    const at = (createdAt: string) => ({ ...fromExtracted(extractedConsejos[0], {}), createdAt });
    expect(
      sortByNewest([at('2025-01-01'), at('2026-01-01'), at('2025-06-01')]).map((c) => c.createdAt),
    ).toEqual(['2026-01-01', '2025-06-01', '2025-01-01']);
  });
});
