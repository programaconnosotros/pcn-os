import { act, screen, waitFor, within } from '@testing-library/react';
import { renderInPlatform as render } from '@/test/platform';
import userEvent from '@testing-library/user-event';
import {
  createJobOffer,
  deleteJobOffer,
  setJobOfferAvailable,
} from '@/actions/job-offers/job-offers';
import type { JobOfferWithAuthor } from '@/lib/job-offers';
import { applyHref } from '@/schemas/job-offer-schema';
import { JobOffersClient, OFFERS_PAGE_SIZE, salaryLabel } from './job-offers-client';

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/actions/job-offers/job-offers', () => ({
  createJobOffer: jest.fn(async () => ({ id: 'new' })),
  updateJobOffer: jest.fn(),
  setJobOfferAvailable: jest.fn(),
  deleteJobOffer: jest.fn(),
}));

const offer = (overrides: Partial<JobOfferWithAuthor> = {}): JobOfferWithAuthor =>
  ({
    id: 'j1',
    title: 'Frontend developer',
    company: 'Acme',
    location: 'Córdoba',
    type: 'full-time',
    modality: 'hibrido',
    seniority: 'senior',
    description: 'Construir producto con React.',
    tags: ['React'],
    applyUrl: 'rrhh@acme.dev',
    available: true,
    closedAt: null,
    imported: false,
    sourceName: null,
    sourceUrl: null,
    latamFriendly: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    authorId: 'u1',
    author: { id: 'u1', name: 'Ana', image: null },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as JobOfferWithAuthor;

const offers = [
  offer(),
  offer({
    id: 'j2',
    title: 'Data engineer',
    company: 'Datos SA',
    modality: 'remoto',
    tags: ['Python'],
    authorId: 'u2',
    author: { id: 'u2', name: 'Bruno', image: null },
  }),
];

describe('applyHref', () => {
  it('links straight to a URL and mails an address', () => {
    expect(applyHref('https://acme.dev/jobs')).toBe('https://acme.dev/jobs');
    expect(applyHref('rrhh@acme.dev')).toBe('mailto:rrhh@acme.dev');
  });
});

describe('JobOffersClient', () => {
  it('lists the offers with how to apply, and filters by text and modality', async () => {
    const user = userEvent.setup();
    render(<JobOffersClient offers={offers} viewer={null} />);

    expect(screen.getByText('2 ofertas abiertas')).toBeInTheDocument();
    const first = screen.getByRole('heading', { name: 'Frontend developer' }).closest('article')!;
    expect(within(first).getByText('híbrido')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /postularme/ })).toHaveAttribute(
      'href',
      'mailto:rrhh@acme.dev',
    );
    expect(screen.getByRole('link', { name: /iniciá sesión para publicar/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '--remoto' }));
    expect(screen.queryByRole('heading', { name: 'Frontend developer' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Data engineer' })).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Buscar ofertas' }), 'kotlin');
    expect(screen.getByText('Ninguna oferta coincide')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /limpiarFiltros/ }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('lets the author close or delete only their own offer', async () => {
    const user = userEvent.setup();
    render(<JobOffersClient offers={offers} viewer={{ id: 'u1', isAdmin: false }} />);

    expect(screen.getAllByRole('button', { name: /Eliminar/ })).toHaveLength(1);
    await user.click(
      screen.getByRole('button', { name: 'Marcar Frontend developer como cubierta' }),
    );
    await waitFor(() => expect(setJobOfferAvailable).toHaveBeenCalledWith('j1', false));
    await user.click(screen.getByRole('button', { name: 'Eliminar Frontend developer' }));
    await waitFor(() => expect(deleteJobOffer).toHaveBeenCalledWith('j1'));
  });

  it('shows where an imported offer came from and links to the original posting', async () => {
    const user = userEvent.setup();
    const url = 'https://jobs.example.com/ramp/123';
    render(
      <JobOffersClient
        offers={[
          offer({
            id: 'j3',
            title: 'Backend engineer',
            company: 'Ramp',
            imported: true,
            sourceName: 'Silver.dev',
            sourceUrl: url,
            applyUrl: url,
            latamFriendly: 'yes',
            salaryMin: 120000,
            salaryMax: 150000,
            currency: 'USD',
            author: { id: 'admin', name: 'Admin', image: null },
          }),
        ]}
        viewer={null}
      />,
    );

    const card = screen.getByRole('heading', { name: 'Backend engineer' }).closest('article')!;
    expect(within(card).getByText('Silver.dev')).toBeInTheDocument();
    expect(within(card).queryByText('Admin')).not.toBeInTheDocument();
    expect(within(card).getByText('USD 120k–150k')).toBeInTheDocument();
    expect(within(card).getByText('desde LATAM')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /verPublicacionOriginal\(\);/ })).toHaveAttribute(
      'href',
      url,
    );
    expect(within(card).queryByRole('link', { name: /postularme/ })).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Buscar ofertas' }), 'silver');
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('shows the flags of the countries an offer is in', () => {
    render(
      <JobOffersClient
        offers={[offer({ location: 'London, UK, San Francisco, CA' })]}
        viewer={null}
      />,
    );

    const article = screen.getByRole('article');
    expect(within(article).getByRole('img', { name: 'Reino Unido' })).toHaveTextContent('🇬🇧');
    expect(within(article).getByRole('img', { name: 'Estados Unidos' })).toHaveTextContent('🇺🇸');
  });

  it('counts every open offer and mounts them a page at a time', () => {
    let trigger = () => {};
    const original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe() {
        trigger = () =>
          this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;

    const many = Array.from({ length: 250 }, (_, i) =>
      offer({ id: `j${i}`, title: `Puesto ${i}` }),
    );
    render(<JobOffersClient offers={many} viewer={null} />);

    expect(screen.getByText('250 ofertas abiertas')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(OFFERS_PAGE_SIZE);
    act(() => trigger());
    expect(screen.getAllByRole('article')).toHaveLength(OFFERS_PAGE_SIZE * 2);
    globalThis.IntersectionObserver = original;
  });

  it('points to interview practice and to other job boards, by how you would be hired', async () => {
    const user = userEvent.setup();
    render(
      <JobOffersClient offers={offers} viewer={null} practice={{ tracks: 20, questions: 1500 }} />,
    );

    expect(screen.getByRole('link', { name: /Practicala antes/ })).toHaveAttribute(
      'href',
      '/entrevistas',
    );
    expect(screen.getByText(/20 tipos/)).toHaveTextContent('1.500 preguntas');
    const boards = screen.getByRole('region', { name: /dónde más buscar/ });
    for (const kind of ['--relación de dependencia', '--contractor', '--freelance'])
      expect(within(boards).getByRole('heading', { name: kind })).toBeInTheDocument();
    expect(within(boards).getByRole('link', { name: /Workana/ })).toHaveAttribute(
      'target',
      '_blank',
    );

    // Searching hides the banner, so the results come first.
    await user.type(screen.getByRole('textbox', { name: 'Buscar ofertas' }), 'data');
    expect(screen.queryByRole('link', { name: /Practicala antes/ })).not.toBeInTheDocument();
  });

  it('writes the pay range short', () => {
    const pay = (salaryMin: number | null, salaryMax: number | null, currency: string | null) =>
      salaryLabel({ salaryMin, salaryMax, currency });
    expect(pay(90000, null, 'USD')).toBe('desde USD 90k');
    expect(pay(null, 2500, 'USD')).toBe('hasta USD 2.500');
    expect(pay(100000, 100000, 'EUR')).toBe('EUR 100k');
    expect(pay(100000, 120000, null)).toBeNull();
    expect(pay(null, null, 'USD')).toBeNull();
  });

  it('posts a new offer from the dialog', async () => {
    const user = userEvent.setup();
    render(<JobOffersClient offers={[]} viewer={{ id: 'u1', isAdmin: false }} />);
    expect(screen.getByText('Todavía no hay ofertas abiertas')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /publicarOferta/ }));
    await user.type(screen.getByLabelText('puesto'), 'QA automation');
    await user.type(screen.getByLabelText('empresa'), 'Testers');
    await user.type(screen.getByLabelText('dónde'), 'Remoto LATAM');
    await user.type(screen.getByLabelText('cómo postularse'), 'https://testers.dev/qa');
    await user.click(screen.getByRole('radio', { name: 'freelance' }));
    await user.type(screen.getByLabelText('tecnologías'), 'Playwright, Cypress');
    await user.type(
      screen.getByLabelText('descripción'),
      'Armar la suite de tests end to end del producto.',
    );
    await user.click(screen.getByRole('button', { name: 'publicarOferta();' }));

    await waitFor(() =>
      expect(createJobOffer).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'QA automation',
          type: 'freelance',
          modality: 'remoto',
          seniority: null,
          tags: ['Playwright', 'Cypress'],
          applyUrl: 'https://testers.dev/qa',
        }),
      ),
    );
  });
});
