import { connection } from 'next/server';
import WrappedIndexPage from './page';

jest.mock('next/server', () => ({ connection: jest.fn() }));

afterEach(() => {
  jest.useRealTimers();
});

const redirectedFrom = async (isoInstant: string) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(isoInstant));
  try {
    await WrappedIndexPage();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected a redirect');
};

describe('/wrapped', () => {
  it.each([
    ['2026-01-15T15:00:00Z', '/wrapped/2026'],
    ['2026-11-30T15:00:00Z', '/wrapped/2026'],
    ['2026-12-01T15:00:00Z', '/wrapped/2026'],
    ['2027-01-10T15:00:00Z', '/wrapped/2026'],
    ['2027-12-01T15:00:00Z', '/wrapped/2027'],
  ])('on %s it goes to %s', async (now, target) => {
    expect(await redirectedFrom(now)).toBe(`NEXT_REDIRECT:${target}`);
  });

  it('reads today only once the request is there', async () => {
    await redirectedFrom('2026-12-03T15:00:00Z');
    expect(connection).toHaveBeenCalled();
  });
});
