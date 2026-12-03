import { thrownBy } from '@/test/pages-m-z';
import Image, { alt, contentType, size } from './opengraph-image';

jest.mock('next/server', () => ({ ...jest.requireActual('next/server'), connection: jest.fn() }));
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('@/lib/og/terminal-card', () => require('@/test/pages-m-z').mockTerminalCard());

const DESCRIPTION =
  'El resumen del año de programaConNosotros: eventos, charlas, conversaciones, consejos y el repo.';

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-03T15:00:00Z'));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('/wrapped/[year] card', () => {
  it('is the terminal card of the year', async () => {
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe('image/png');
    expect(alt).toBe(DESCRIPTION);
    expect(await Image({ params: Promise.resolve({ year: '2026' }) })).toEqual({
      card: {
        path: 'wrapped/2026',
        command: 'git log --since=2026-01-01',
        title: 'Wrapped 2026',
        description: DESCRIPTION,
        meta: ['resumen del año'],
      },
    });
  });

  it('is not found for a year that does not exist', async () => {
    expect(await thrownBy(() => Image({ params: Promise.resolve({ year: '2099' }) }))).toBe(
      'NEXT_NOT_FOUND',
    );
  });
});
