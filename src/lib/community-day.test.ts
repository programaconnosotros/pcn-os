import { communityDay } from './community-day';

describe('communityDay', () => {
  it("counts the day in Argentina's time zone", () => {
    // 01:30 UTC is still the evening before in Buenos Aires (UTC-3).
    expect(communityDay(new Date('2026-12-16T01:30:00Z'))).toBe('2026-12-15');
    expect(communityDay(new Date('2026-12-16T03:30:00Z'))).toBe('2026-12-16');
  });
});
