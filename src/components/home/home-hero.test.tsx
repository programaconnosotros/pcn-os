import { render, screen } from '@testing-library/react';
import { HomeHero } from './home-hero';

jest.mock('@/components/ui/install-app-button', () => ({
  HeroInstallButton: () => <div data-testid="install" />,
}));

// Midday in Argentina (UTC-3), so the day is the same there and in UTC.
const renderOn = (isoDay: string, userName: string | null = null) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(`${isoDay}T15:00:00Z`));
  return render(<HomeHero userName={userName} />);
};

afterEach(() => jest.useRealTimers());

describe('HomeHero', () => {
  it('invites guests to sign up, log in or just join WhatsApp', () => {
    render(<HomeHero userName={null} title={<h2>Inicio</h2>} />);

    expect(screen.getByRole('heading', { name: 'Inicio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Programácon nosotros.');
    expect(screen.getByText('guest@pcn')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /crearCuenta/ })).toHaveAttribute(
      'href',
      '/crear-cuenta',
    );
    expect(screen.getByRole('link', { name: /iniciarSesion/ })).toHaveAttribute(
      'href',
      '/iniciar-sesion',
    );
    expect(screen.getByRole('link', { name: /Solo quiero el WhatsApp/ })).toBeInTheDocument();
    expect(screen.getByText(/Gratis · Sin spam · Desde 2020/)).toBeInTheDocument();
    expect(screen.getByTestId('install')).toBeInTheDocument();
  });

  it('greets a member by first name with a shell-safe user name', () => {
    render(<HomeHero userName="Agustín Sánchez" />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hola, Agustín.');
    expect(screen.getByText('agustin@pcn')).toBeInTheDocument();
    expect(screen.getByText('sesión iniciada como agustin@pcn')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /verProximosEventos/ })).toHaveAttribute(
      'href',
      '/eventos',
    );
    expect(screen.getByRole('link', { name: /abrirWhatsApp/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /crearCuenta/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Gratis · Sin spam/)).not.toBeInTheDocument();
  });

  it('invites everyone to the wrapped during December of its first year', () => {
    const { container, unmount } = renderOn('2026-12-04');

    const ribbon = screen.getByRole('link', { name: /Wrapped/ });
    expect(ribbon).toHaveAttribute('href', '/wrapped');
    expect(ribbon).toHaveTextContent('Wrapped 2026ver →');
    expect(screen.getByText('Wrapped 2026')).toHaveClass('featured-text');
    expect(ribbon.querySelector('.featured-shine')?.parentElement).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    // Right above the stats panel, inside the block that enters with it.
    const panel = container.querySelector('.animate-in.zoom-in-\\[0\\.98\\]')!;
    expect(panel.firstElementChild).toBe(ribbon);
    expect(panel.lastElementChild).toHaveTextContent('~/pcn $ stats --comunidad');
    unmount();

    renderOn('2026-12-31', 'Agustín Sánchez');
    expect(screen.getByRole('link', { name: /Wrapped/ })).toHaveTextContent('Wrapped 2026');
  });

  it.each(['2026-11-30', '2027-01-01', '2027-12-15'])(
    'leaves the hero as it was on %s, without the wrapped ribbon',
    (day) => {
      const { container } = renderOn(day);

      expect(screen.queryByRole('link', { name: /Wrapped/ })).not.toBeInTheDocument();
      expect(container.querySelector('.featured-shine, .featured-text')).toBeNull();
      const panel = container.querySelector('.animate-in.zoom-in-\\[0\\.98\\]')!;
      expect(panel.children).toHaveLength(1);
      expect(panel).toHaveTextContent('~/pcn $ stats --comunidad');
      expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
        '/crear-cuenta',
        '/iniciar-sesion',
        expect.stringContaining('whatsapp'),
      ]);
    },
  );

  it('shows the community figures, counting its own age', () => {
    render(<HomeHero userName={null} />);
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText(String(new Date().getFullYear() - 2020))).toBeInTheDocument();
    expect(screen.getByText('Años de comunidad')).toBeInTheDocument();
  });
});
