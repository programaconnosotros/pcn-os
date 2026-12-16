import { render, screen, within } from '@testing-library/react';
import { ProfileActivityHeatmap, profileActivityStats } from './profile-activity-heatmap';

describe('profileActivityStats', () => {
  it('counts only the last 365 days', () => {
    const { stats, from } = profileActivityStats(
      ['2026-12-15', '2026-12-14', '2026-12-14', '2026-06-01', '2025-12-15', '2024-01-01'],
      '2026-12-15',
    );
    expect(from).toBe('2025-12-16');
    expect(Object.fromEntries(stats.map(({ label, value }) => [label, value]))).toEqual({
      participaciones: 4,
      'días activos': 3,
      'racha más larga': 2,
    });
  });
});

describe('ProfileActivityHeatmap', () => {
  it('draws a year of days, lit where there was activity', () => {
    render(<ProfileActivityHeatmap dates={['2026-12-14', '2026-12-14']} today="2026-12-15" />);

    const map = within(screen.getByRole('region', { name: 'actividad en la comunidad' }));
    expect(
      map.getByRole('img', { name: /^2 participaciones · lunes, 14 de diciembre/ }),
    ).toBeInTheDocument();
    expect(
      map.getByRole('img', { name: /^sin actividad · martes, 15 de diciembre/ }),
    ).toBeInTheDocument();
    expect(map.getAllByRole('img').length).toBeGreaterThanOrEqual(365);
  });
});
