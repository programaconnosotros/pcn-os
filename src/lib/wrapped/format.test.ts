import {
  dayMonth,
  formatLines,
  formatPercent1,
  joinNames,
  monthInitial,
  monthLong,
  monthShort,
  plural,
  pluralWord,
  roundPercent,
  shortDate,
  titleSize,
} from './format';

describe('plural and pluralWord', () => {
  it('write the singular only for one', () => {
    expect(plural(1, 'foto', 'fotos')).toBe('1 foto');
    expect(plural(0, 'foto', 'fotos')).toBe('0 fotos');
    expect(plural(7, 'foto', 'fotos')).toBe('7 fotos');
    expect(pluralWord(1, 'voz', 'voces')).toBe('voz');
    expect(pluralWord(2, 'voz', 'voces')).toBe('voces');
  });
});

describe('months', () => {
  it('name each month', () => {
    expect(monthLong(0)).toBe('enero');
    expect(monthLong(9)).toBe('octubre');
    expect(monthShort(8)).toBe('sep');
    expect(monthShort(0)).toBe('ene');
    expect(monthInitial(11)).toBe('d');
  });
});

describe('dates', () => {
  it('writes an instant as a short day and month in Argentine time, without a dot', () => {
    expect(shortDate(new Date('2026-02-20T22:00:00Z'))).toBe('20 feb');
    // 02:00Z on the 21st is still the 20th in Argentina.
    expect(shortDate(new Date('2026-02-21T02:00:00Z'))).toBe('20 feb');
    expect(shortDate(new Date('2026-06-05T15:00:00Z'))).toBe('5 jun');
    expect(shortDate(new Date('2026-09-10T15:00:00Z'))).toBe('10 sep');
  });

  it('writes a data file date as a day and a month', () => {
    expect(dayMonth('2026-10-02')).toBe('2 de octubre');
    expect(dayMonth('2026-01-31')).toBe('31 de enero');
  });
});

describe('numbers and lists', () => {
  it('joins names', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A y B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B y C');
  });

  it('formats lines and percentages as Argentina does', () => {
    expect(formatLines(266515)).toBe('266.515');
    expect(formatPercent1(98.5264)).toBe('98,5');
    expect(formatPercent1(100)).toBe('100,0');
  });

  it('rounds a share and survives a zero total', () => {
    expect(roundPercent(139, 260)).toBe(53);
    expect(roundPercent(31, 125)).toBe(25);
    expect(roundPercent(3, 0)).toBe(0);
  });
});

describe('titleSize', () => {
  it('keeps a short title at the largest step', () => {
    expect(titleSize('Hackatón PCN')).toBe('xl');
    expect(titleSize('NextGen Software 2026')).toBe('xl');
  });

  it('steps down when the title is long', () => {
    expect(titleSize('Café virtual: system design para entrevistas')).toBe('lg');
    expect(titleSize('a '.repeat(31).trim())).toBe('md');
  });

  it('steps down when one word would not fit a line, however short the title', () => {
    expect(titleSize('Meetup arquitectura')).toBe('lg');
    expect(titleSize('programaConNosotros')).toBe('md');
    expect(titleSize('Superteamargentinahackathon')).toBe('sm');
  });
});
