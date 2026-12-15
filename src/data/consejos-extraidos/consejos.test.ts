import { isThirdPerson } from '@/lib/third-person';
import raw from './consejos.json';

// The consejos are shown as published by the member, so they speak in first person (or address
// the reader): see src/lib/third-person.ts.

describe('extracted consejos', () => {
  it('are written in the member’s own voice, never in third person', () => {
    const offenders = raw.filter(({ content }) => isThirdPerson(content)).map(({ id }) => id);
    expect(offenders).toEqual([]);
  });
});
