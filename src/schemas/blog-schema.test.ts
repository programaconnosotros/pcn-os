import {
  MAX_BLOG_TAGS,
  blogPostFormSchema,
  blogPostInputSchema,
  buildSocialDraftFromBlog,
  estimateReadingMinutes,
  parseBlogTags,
  slugifyBlogTitle,
} from './blog-schema';

describe('blog-schema helpers', () => {
  it('slugifies titles without accents or punctuation', () => {
    expect(slugifyBlogTitle('Cómo migramos PostgreSQL 16 → 17!')).toBe(
      'como-migramos-postgresql-16-17',
    );
    expect(slugifyBlogTitle('   ')).toBe('articulo');
  });

  it('normalizes, deduplicates and caps blog tags', () => {
    expect(parseBlogTags('Next.js, next.js,  Postgres , Árboles, a, b, c')).toEqual([
      'next.js',
      'postgres',
      'arboles',
      'a',
      'b',
    ]);
    expect(parseBlogTags('1, 2, 3, 4, 5, 6, 7')).toHaveLength(MAX_BLOG_TAGS);
  });

  it('estimates reading time with a minimum of 1 minute', () => {
    expect(estimateReadingMinutes('Hola mundo')).toBe(1);
    const words = Array.from({ length: 450 }, () => 'codigo').join(' ');
    expect(estimateReadingMinutes(words)).toBe(3);
  });

  it('validates blogPostFormSchema and rejects non-https cover URLs', () => {
    const valid = blogPostFormSchema.safeParse({
      title: 'Guía práctica de índices en Postgres',
      summary: 'Aprendé cuándo usar B-Tree, GIN y BRIN en tus consultas.',
      content: 'a'.repeat(120),
      tagsInput: 'postgres, backend',
      coverImageUrl: 'https://example.com/cover.png',
    });
    expect(valid.success).toBe(true);

    const badUrl = blogPostFormSchema.safeParse({
      title: 'Guía práctica de índices en Postgres',
      summary: 'Aprendé cuándo usar B-Tree, GIN y BRIN en tus consultas.',
      content: 'a'.repeat(120),
      tagsInput: '',
      coverImageUrl: 'javascript:alert(1)',
    });
    expect(badUrl.success).toBe(false);
  });

  it('parses blogPostInputSchema and strips blank cover URLs to null', () => {
    const parsed = blogPostInputSchema.safeParse({
      title: 'Un título válido',
      summary: 'Un resumen lo suficientemente largo para la tarjeta.',
      content: 'Contenido de prueba. '.repeat(10),
      tags: ['TypeScript', 'typescript', 'NextJS'],
      coverImageUrl: '   ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.coverImageUrl).toBeNull();
      expect(parsed.data.tags).toEqual(['typescript', 'nextjs']);
    }
  });

  it('builds a social media draft including canonical link and hashtags', () => {
    const draft = buildSocialDraftFromBlog({
      title: 'Aprendiendo Next.js',
      summary: 'Una guía directa para arrancar con App Router.',
      slug: 'aprendiendo-nextjs',
      authorName: 'Ana Pérez',
      tags: ['nextjs', 'react'],
      siteUrl: 'https://programaconnosotros.com/',
      channel: 'LINKEDIN',
    });
    expect(draft).toContain('programaConNosotros');
    expect(draft).toContain('https://programaconnosotros.com/blog/aprendiendo-nextjs');
    expect(draft).toContain('Por Ana Pérez');
    expect(draft).toContain('#nextjs #react');
    expect(draft.length).toBeLessThanOrEqual(3000);
  });
});
