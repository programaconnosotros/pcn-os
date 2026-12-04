import {
  defaultWrappedYear,
  FIRST_WRAPPED_YEAR,
  isFirstWrappedDecember,
  monthIndexIn,
  parseWrappedYear,
  yearIn,
} from './year';

// Midday in Argentina (UTC-3) is 15:00Z, so these dates are the same day there and in UTC.
const at = (isoDay: string) => new Date(`${isoDay}T15:00:00Z`);

describe('yearIn and monthIndexIn', () => {
  it('use the Argentine calendar, not UTC', () => {
    // 01:30Z on 1 January is still 31 December at 22:30 in Argentina.
    const newYearInUtc = new Date('2027-01-01T01:30:00Z');
    expect(yearIn(newYearInUtc)).toBe(2026);
    expect(monthIndexIn(newYearInUtc)).toBe(11);
    expect(yearIn(at('2027-01-01'))).toBe(2027);
    expect(monthIndexIn(at('2027-01-01'))).toBe(0);
  });
});

describe('parseWrappedYear', () => {
  const now = at('2026-12-03');

  it('accepts the years from the first one to the current one', () => {
    expect(parseWrappedYear(String(FIRST_WRAPPED_YEAR), now)).toBe(FIRST_WRAPPED_YEAR);
    expect(parseWrappedYear('2026', at('2028-02-10'))).toBe(2026);
    expect(parseWrappedYear('2028', at('2028-02-10'))).toBe(2028);
  });

  it('rejects anything else', () => {
    for (const value of ['2025', '2027', '2099', 'abc', '2026.5', '02026', '', ' 2026', '-2026']) {
      expect(parseWrappedYear(value, now)).toBeNull();
    }
  });

  it('reads the current year from the date it is given', () => {
    expect(parseWrappedYear('2027', at('2026-12-31'))).toBeNull();
    expect(parseWrappedYear('2027', at('2027-01-01'))).toBe(2027);
  });
});

describe('defaultWrappedYear', () => {
  it.each([
    ['2026-01-15', 2026],
    ['2026-11-30', 2026],
    ['2026-12-01', 2026],
    ['2027-01-10', 2026],
    ['2027-11-30', 2026],
    ['2027-12-01', 2027],
  ])('on %s it is %s', (day, expected) => {
    expect(defaultWrappedYear(at(day))).toBe(expected);
  });

  it('never goes below the first year', () => {
    expect(defaultWrappedYear(at('2025-03-01'))).toBe(FIRST_WRAPPED_YEAR);
  });
});

describe('isFirstWrappedDecember', () => {
  it.each([
    ['2026-11-30', false],
    ['2026-12-01', true],
    ['2026-12-31', true],
    ['2027-01-01', false],
    ['2027-12-15', false],
  ])('on %s it is %s', (day, expected) => {
    expect(isFirstWrappedDecember(at(day))).toBe(expected);
  });

  it('ends at midnight in Argentina, not in UTC', () => {
    // 01:30Z on 1 January is still 31 December at 22:30 in Argentina.
    expect(isFirstWrappedDecember(new Date('2027-01-01T01:30:00Z'))).toBe(true);
    expect(isFirstWrappedDecember(new Date('2027-01-01T03:00:00Z'))).toBe(false);
  });
});
