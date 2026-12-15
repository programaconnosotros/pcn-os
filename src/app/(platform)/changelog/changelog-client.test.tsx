import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { VisibleChangelogEntry } from '@/lib/changelog';
import { renderInPlatform } from '@/test/platform';
import { ChangelogClient } from './changelog-client';
import { changelogStats } from './changelog-pulse';

const entries: VisibleChangelogEntry[] = [
  {
    date: '2025-03-10',
    area: 'feed',
    title: 'Nuevo feed',
    description: 'Todo lo que pasa en la comunidad',
    href: '/feed',
    adminOnly: false,
    authors: [
      { login: 'agus-sanc', user: { id: 'u1', name: 'Agustín Sánchez', image: null } },
      { login: 'externo', user: null },
    ],
  },
  {
    date: '2025-03-10',
    area: 'admin',
    title: 'Monitoreo',
    description: 'Errores y logs',
    adminOnly: true,
    authors: [{ login: 'bruno', user: null }],
  },
  {
    date: '2025-02-01',
    area: 'eventos',
    title: 'Inscripciones',
    description: 'Lista de espera',
    adminOnly: false,
    authors: [],
  },
];

const titles = () => Array.from(document.querySelectorAll('article h3'), (h) => h.textContent);

// Interaction tests run slowly when the whole suite shares a busy machine
jest.setTimeout(20_000);

describe('ChangelogClient', () => {
  it('lists the changes by day with authors and links', () => {
    renderInPlatform(<ChangelogClient entries={entries} isAdmin={false} today="2025-03-12" />);

    expect(Array.from(document.querySelectorAll('section time'), (t) => t.textContent)).toEqual([
      '2025-03-10',
      '2025-02-01',
    ]);
    expect(screen.getByRole('link', { name: 'Nuevo feed' })).toHaveAttribute('href', '/feed');
    expect(screen.getByTitle('Ver el perfil de Agustín Sánchez')).toHaveAttribute(
      'href',
      '/perfil/u1',
    );
    expect(screen.getAllByTitle('Sin perfil vinculado en PCN')).toHaveLength(2);
    expect(screen.getByText('solo admins')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vincular perfiles/ })).not.toBeInTheDocument();
    expect(document.querySelector('p[aria-live]')).toHaveTextContent('3/3 cambios');
  });

  it('links admins to the identity links', () => {
    renderInPlatform(<ChangelogClient entries={entries} isAdmin today="2025-03-12" />);

    expect(screen.getByRole('link', { name: /vincular perfiles/ })).toHaveAttribute(
      'href',
      '/vinculos',
    );
  });

  it('searches titles, areas and authors without accents', async () => {
    const user = userEvent.setup();
    renderInPlatform(<ChangelogClient entries={entries} isAdmin={false} today="2025-03-12" />);
    const search = screen.getByRole('textbox', { name: 'Buscar cambios' });

    await user.type(search, 'agustin');
    expect(titles()).toEqual(['Nuevo feed']);

    await user.clear(search);
    await user.type(search, 'eventos');
    expect(titles()).toEqual(['Inscripciones']);

    await user.type(search, 'zzz');
    expect(screen.getByText('git log --grep="eventoszzz"')).toBeInTheDocument();
  });

  it('maps the changes by day, and a day clears the search and scrolls to it', async () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    renderInPlatform(<ChangelogClient entries={entries} isAdmin={false} today="2025-03-12" />);

    const pulse = screen.getByRole('region', { name: 'Pulso del desarrollo' });
    expect(pulse).toHaveTextContent('3cambios');
    expect(pulse).toHaveTextContent('2días con cambios');
    expect(
      screen.getByRole('button', { name: /^sin cambios · martes, 11 de marzo/ }),
    ).toBeDisabled();

    await user.type(screen.getByRole('textbox', { name: 'Buscar cambios' }), 'eventos');
    expect(titles()).toEqual(['Inscripciones']);

    await user.click(
      screen.getByRole('button', { name: /^2 cambios · lunes, 10 de marzo de 2025/ }),
    );
    expect(titles()).toEqual(['Nuevo feed', 'Monitoreo', 'Inscripciones']);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(document.getElementById('d-2025-03-10')).toBeInTheDocument();
  });

  it('counts the longest run of days in a row and the last 30 days', () => {
    const { stats } = changelogStats(
      ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-03', '2025-02-20', '2025-03-01'],
      '2025-03-05',
    );
    expect(Object.fromEntries(stats.map(({ label, value }) => [label, value]))).toEqual({
      cambios: 6,
      'días con cambios': 5,
      'racha más larga': 3,
      'últimos 30 días': 2,
    });
  });

  it('shows 0 results when there are no entries', () => {
    renderInPlatform(<ChangelogClient entries={[]} isAdmin={false} today="2025-03-12" />);

    expect(screen.getByText('0 commits')).toBeInTheDocument();
  });
});
