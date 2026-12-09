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

  it.each(['2026-11-30', '2026-12-04', '2027-01-01', '2027-06-15'])(
    'invites everyone to the wrapped on %s, signed in or not',
    (day) => {
      const { unmount } = renderOn(day);
      expect(screen.getByRole('link', { name: /Wrapped/ })).toHaveTextContent('Wrapped 2026ver →');
      unmount();

      renderOn(day, 'Agustín Sánchez');
      expect(screen.getByRole('link', { name: /Wrapped/ })).toHaveTextContent('Wrapped 2026ver →');
    },
  );

  it.each([
    ['2027-11-30', 'Wrapped 2026'],
    ['2027-12-01', 'Wrapped 2027'],
  ])('on %s the ribbon says %s', (day, text) => {
    renderOn(day);
    expect(screen.getByRole('link', { name: /Wrapped/ })).toHaveTextContent(`${text}ver →`);
  });

  it('renders a single wrapped ribbon that links to /wrapped and keeps its shine', () => {
    renderOn('2026-12-04');

    const ribbons = screen.getAllByRole('link', { name: /Wrapped/ });
    expect(ribbons).toHaveLength(1);
    const [ribbon] = ribbons;
    expect(ribbon).toHaveAttribute('href', '/wrapped');
    expect(screen.getByText('Wrapped 2026')).toHaveClass('featured-text');
    expect(ribbon.querySelector('.featured-shine')?.parentElement).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    // The ribbon comes last in the DOM order of the hero's links, so the tab order is the same.
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/crear-cuenta',
      '/iniciar-sesion',
      expect.stringContaining('whatsapp'),
      '/wrapped',
    ]);
  });

  it('keeps the look of the ribbon and of the stats panel', () => {
    renderOn('2026-12-04');

    expect(screen.getByRole('link', { name: /Wrapped/ })).toHaveClass(
      'border-pcnGreen-400',
      'bg-pcnGreen/[0.08]',
    );
    const panelBox = screen.getByText('~/pcn $ stats --comunidad').closest('.rounded-lg');
    expect(panelBox).toHaveClass('border-pcnGreen-400', 'bg-black/80');
  });

  it('puts the ribbon first inside the block that enters with the stats panel', () => {
    const { container } = renderOn('2026-12-04');

    const block = container.querySelector('.animate-in.zoom-in-\\[0\\.98\\]')!;
    expect(block.children).toHaveLength(2);
    expect(block.firstElementChild).toBe(screen.getByRole('link', { name: /Wrapped/ }));
    expect(block.lastElementChild).toHaveTextContent('~/pcn $ stats --comunidad');
  });

  it('shows the community figures, counting its own age', () => {
    render(<HomeHero userName={null} />);
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText(String(new Date().getFullYear() - 2020))).toBeInTheDocument();
    expect(screen.getByText('Años de comunidad')).toBeInTheDocument();
  });
});
