import { screen, within } from '@testing-library/react';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/actions/auth/get-current-session';
import { MCP_TOOL_CATALOG } from '@/lib/mcp/catalog';
import { MCP_URL } from '@/lib/mcp/clients';
import { getMcpUsage, type McpUsage } from '@/lib/mcp/usage';
import { listMcpConnections } from '@/lib/oauth/connections';
import { renderInPlatform } from '@/test/platform';
import McpAdminPage, { metadata } from './page';

jest.mock('next/server', () => ({ connection: jest.fn() }));
jest.mock('@/actions/auth/get-current-session', () => ({ getCurrentSession: jest.fn() }));
jest.mock('@/lib/mcp/usage', () => ({ USAGE_DAYS: 30, LOG_LIMIT: 100, getMcpUsage: jest.fn() }));
jest.mock('@/lib/oauth/connections', () => ({ listMcpConnections: jest.fn() }));

const NOW = Date.now();

const usage = (overrides: Partial<McpUsage> = {}): McpUsage => ({
  total: 40,
  failed: 2,
  avgDurationMs: 85,
  lastCallAt: new Date(NOW - 5 * 60_000),
  daily: Array.from({ length: 30 }, (_, index) => ({
    day: new Date(NOW - (29 - index) * 86_400_000),
    count: index === 29 ? 40 : 0,
  })),
  tools: [
    { tool: 'list_events', count: 30, failed: 0, avgDurationMs: 40 },
    { tool: 'get_event', count: 10, failed: 2, avgDurationMs: 1500 },
  ],
  clients: [{ client: 'Claude Code', count: 40 }],
  admins: [{ userId: 'a1', name: 'grace hopper', count: 40, lastCallAt: new Date(NOW) }],
  log: [
    {
      id: 'c1',
      tool: 'get_event',
      kind: 'read',
      ok: false,
      error: 'Evento no encontrado',
      durationMs: 12,
      args: { id: 'evt_1', fields: [] },
      clientName: 'Claude Code',
      createdAt: new Date(NOW),
      user: { id: 'a1', name: 'grace hopper' },
    },
    {
      id: 'c2',
      tool: 'create_announcement',
      kind: 'write',
      ok: true,
      error: null,
      durationMs: 2300,
      args: { fields: ['title', 'content'] },
      clientName: 'Claude',
      createdAt: new Date(NOW - 60_000),
      user: null,
    },
  ],
  ...overrides,
});

const asAdmin = () =>
  jest.mocked(getCurrentSession).mockResolvedValue({
    user: { id: 'admin', role: 'ADMIN' },
  } as never);

const renderPage = async (params: Record<string, string> = {}) =>
  renderInPlatform(await McpAdminPage({ searchParams: Promise.resolve(params) }));

beforeEach(() => {
  jest.mocked(getMcpUsage).mockResolvedValue(usage());
  jest.mocked(listMcpConnections).mockResolvedValue([{} as never, {} as never]);
});

describe('McpAdminPage', () => {
  it('is an admin-only page kept out of search engines', async () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    jest.mocked(getCurrentSession).mockResolvedValue({ user: { role: 'USER' } } as never);
    await expect(McpAdminPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      'NEXT_REDIRECT:/',
    );
    expect(redirect).toHaveBeenCalledWith('/');
    expect(getMcpUsage).not.toHaveBeenCalled();
  });

  it('shows the totals of the last 30 days and links to the connections', async () => {
    asAdmin();
    await renderPage();

    expect(screen.getByText(`${MCP_TOOL_CATALOG.length} tools · 2 conexiones`)).toBeVisible();
    expect(screen.getByRole('link', { name: /invocaciones 40/ })).toHaveAttribute('href', '#log');
    expect(screen.getByRole('link', { name: /Requiere atención errores 5%/ })).toHaveAttribute(
      'href',
      '/admin/mcp?estado=error#log',
    );
    expect(screen.getByText('85 ms')).toBeVisible();
    expect(screen.getByRole('link', { name: /conexiones 2/ })).toHaveAttribute(
      'href',
      '/admin/conexiones-mcp',
    );
    expect(
      screen.getByRole('img', {
        name: 'Invocaciones por día: 40 invocaciones en 30 días, máximo 40 en un día',
      }),
    ).toBeVisible();
  });

  it('explains how to connect each client, with commands to copy', async () => {
    asAdmin();
    await renderPage();

    const connect = screen.getByRole('heading', { name: 'conectar' }).closest('section')!;
    expect(within(connect).getByRole('heading', { name: /Claude Code soportado/ })).toBeVisible();
    expect(
      within(connect).getByText(`claude mcp add --transport http pcn ${MCP_URL}`),
    ).toBeVisible();
    expect(within(connect).getByRole('heading', { name: /ChatGPT no soportado/ })).toBeVisible();
    expect(within(connect).getAllByRole('button', { name: /Copiar/ }).length).toBeGreaterThan(1);
  });

  it('lists every tool with its kind and usage', async () => {
    asAdmin();
    await renderPage();

    const tools = screen.getByRole('heading', { name: 'tools' }).closest('section')!;
    const rows = within(tools).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(MCP_TOOL_CATALOG.length);
    const getEvent = within(tools).getByRole('link', { name: 'get_event' }).closest('tr')!;
    expect(getEvent).toHaveTextContent(/lectura.*10.*2.*1\.5 s/);
    const remove = within(tools).getByRole('link', { name: 'delete_announcement' }).closest('tr')!;
    expect(remove).toHaveTextContent(/destructiva.*0.*0.*—/);
  });

  it('logs each call with its admin, client, ids and argument names', async () => {
    asAdmin();
    await renderPage();

    const log = screen.getByRole('heading', { name: 'log' }).closest('section')!;
    const failed = within(log).getByText('Evento no encontrado').closest('tr')!;
    expect(failed).toHaveTextContent(/Grace Hopper.*Claude Code.*get_event.*id=evt_1.*error/);
    expect(within(failed).getByRole('link', { name: 'Grace Hopper' })).toHaveAttribute(
      'href',
      '/perfil/a1',
    );
    const write = within(log).getByRole('link', { name: 'create_announcement' }).closest('tr')!;
    expect(write).toHaveTextContent(/cuenta borrada.*Claude.*title, content.*ok.*2\.3 s/);
  });

  it('filters the log by tool or by failed calls, ignoring a malformed tool', async () => {
    asAdmin();
    await renderPage({ tool: 'get_event', estado: 'error' });
    expect(getMcpUsage).toHaveBeenLastCalledWith({ tool: 'get_event', failed: true });
    expect(screen.getByText(/grep get_event \| grep error/)).toBeVisible();
    expect(screen.getByRole('link', { name: /ver todo/ })).toHaveAttribute(
      'href',
      '/admin/mcp#log',
    );

    await renderPage({ tool: "x'; DROP" });
    expect(getMcpUsage).toHaveBeenLastCalledWith({ tool: undefined, failed: false });
  });

  it('says when nobody used the MCP yet', async () => {
    asAdmin();
    jest
      .mocked(getMcpUsage)
      .mockResolvedValue(
        usage({ total: 0, failed: 0, tools: [], clients: [], admins: [], log: [] }),
      );
    await renderPage();
    expect(screen.getByText('todavía nadie usó el MCP')).toBeVisible();
    expect(screen.getByText('no hay invocaciones todavía')).toBeVisible();
    expect(screen.queryByLabelText('Requiere atención')).not.toBeInTheDocument();
  });
});
