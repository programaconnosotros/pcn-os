import { accountStats } from './community';

const stats = {
  members: 372,
  joinedByYear: [
    { label: '2025', value: 66 },
    { label: '2026', value: 306 },
  ],
  provinces: [
    { label: 'Tucumán', value: 200 },
    { label: 'Salta', value: 30 },
    { label: 'Jujuy', value: 4 },
  ],
};

describe('accountStats', () => {
  it('has the accounts of the year, the total today and the provinces', () => {
    expect(accountStats(stats, 2026)).toEqual({ newAccounts: 306, total: 372, provinces: 3 });
  });

  it('has no new accounts for a year nobody joined in', () => {
    expect(accountStats(stats, 2031)).toEqual({ newAccounts: 0, total: 372, provinces: 3 });
  });
});
