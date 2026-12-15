import { socialPostSchema, socialStatusSchema } from './social-post-schema';

const issues = (input: unknown) => {
  const parsed = socialPostSchema.safeParse(input);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe('socialPostSchema', () => {
  it('fills the defaults and turns the date into a Date', () => {
    expect(
      socialPostSchema.parse({
        channel: 'LINKEDIN',
        title: '',
        scheduledFor: '2026-12-20T18:00:00-03:00',
      }),
    ).toEqual({
      channel: 'LINKEDIN',
      title: null,
      text: '',
      images: [],
      pdfUrl: null,
      scheduledFor: new Date('2026-12-20T21:00:00Z'),
      publishedUrl: null,
      eventId: null,
    });
  });

  it('holds each network to its limits', () => {
    expect(issues({ channel: 'INSTAGRAM_POST', text: 'x'.repeat(2201) })).toEqual([
      'En instagram post el texto llega hasta 2200 caracteres',
    ]);
    expect(issues({ channel: 'LINKEDIN', text: 'x'.repeat(2500) })).toEqual([]);
    expect(issues({ channel: 'LINKEDIN', images: Array(15).fill('a') })).toEqual([]);
    expect(issues({ channel: 'INSTAGRAM_STORY', images: Array(11).fill('a') })).toEqual([
      'En instagram story van hasta 10 imágenes',
    ]);
  });

  it('keeps the PDF for LinkedIn, without images', () => {
    expect(issues({ channel: 'INSTAGRAM_POST', pdfUrl: 'media/a.pdf' })).toEqual([
      'El PDF es solo para LinkedIn',
    ]);
    expect(issues({ channel: 'LINKEDIN', pdfUrl: 'media/a.pdf', images: ['media/a.png'] })).toEqual(
      ['Un post de LinkedIn lleva imágenes o un PDF, no las dos cosas'],
    );
  });

  it('takes only https links to the published post and dates with a zone', () => {
    expect(issues({ channel: 'LINKEDIN', publishedUrl: 'http://x.com' })).toEqual([
      'Poné un link https',
    ]);
    expect(issues({ channel: 'LINKEDIN', scheduledFor: '2026-12-20 18:00' })).toEqual([
      'Fecha ISO 8601 con zona',
    ]);
    expect(issues({ channel: 'TIKTOK' })).toEqual(['Elegí la red']);
  });
});

describe('socialStatusSchema', () => {
  it('takes a known status with its optional date and link', () => {
    expect(socialStatusSchema.safeParse({ status: 'SCHEDULED' }).success).toBe(true);
    expect(socialStatusSchema.safeParse({ status: 'ARCHIVED' }).success).toBe(false);
  });
});
