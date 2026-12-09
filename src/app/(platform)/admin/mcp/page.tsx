import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { DailyBars } from '@/components/admin/daily-bars';
import { Kpi, Panel, timeAgo } from '@/components/admin/dashboard';
import { PageTitle } from '@/components/ui/page-title';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { StickyHeader } from '@/components/ui/sticky-header';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableTag,
} from '@/components/ui/table';
import { requireAdminPage } from '@/lib/admin';
import { MCP_TOOL_CATALOG, type McpToolSummary } from '@/lib/mcp/catalog';
import { MCP_CLIENT_GUIDES, MCP_URL, type McpClientStatus } from '@/lib/mcp/clients';
import { LOG_LIMIT, USAGE_DAYS, getMcpUsage, type McpLogEntry } from '@/lib/mcp/usage';
import { listMcpConnections } from '@/lib/oauth/connections';
import { displayName } from '@/lib/people-names';
import { tabTitle } from '@/lib/tab-title';
import { cn } from '@/lib/utils';
import { CommandSnippet } from './command-snippet';

export const metadata: Metadata = {
  title: tabTitle.sudo('admin/mcp'),
  robots: { index: false, follow: false },
};

const TZ = 'America/Argentina/Buenos_Aires';
const logTimeFormat = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: TZ,
});

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;

const STATUS: Record<McpClientStatus, { label: string; tone: 'green' | 'warn' | 'danger' }> = {
  supported: { label: 'soportado', tone: 'green' },
  untested: { label: 'sin probar', tone: 'warn' },
  unsupported: { label: 'no soportado', tone: 'danger' },
};

const KindTag = ({ tool }: { tool: Pick<McpToolSummary, 'kind' | 'destructive'> }) => {
  if (tool.destructive) return <TableTag tone="danger">destructiva</TableTag>;
  if (tool.kind === 'write') return <TableTag tone="warn">escritura</TableTag>;
  return <TableTag>lectura</TableTag>;
};

const formatMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

/** "id=evt_1 · limit, offset": the ids and argument names the log keeps, never their values. */
const formatArgs = (args: McpLogEntry['args']) => {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return '';
  const { id, kind, fields } = args as { id?: unknown; kind?: unknown; fields?: unknown };
  const parts = [
    typeof id === 'string' && `id=${id}`,
    typeof kind === 'string' && `kind=${kind}`,
    Array.isArray(fields) && fields.filter((field) => field !== 'kind').join(', '),
  ].filter(Boolean);
  return parts.join(' · ');
};

const logHref = (filter: { tool?: string; failed?: boolean }) => {
  const params = new URLSearchParams();
  if (filter.tool) params.set('tool', filter.tool);
  if (filter.failed) params.set('estado', 'error');
  const query = params.toString();
  return `/admin/mcp${query ? `?${query}` : ''}#log`;
};

// What an admin needs to use the MCP server: how to connect each client, which tools there are,
// how they are being used and the log of every call (src/lib/mcp/usage.ts).
export default async function McpAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  await connection();

  const params = await searchParams;
  const toolParam = typeof params.tool === 'string' ? params.tool : undefined;
  const filter = {
    tool: toolParam && TOOL_NAME.test(toolParam) ? toolParam : undefined,
    failed: params.estado === 'error',
  };

  const [usage, connections] = await Promise.all([getMcpUsage(filter), listMcpConnections()]);
  const usesByTool = new Map(usage.tools.map((row) => [row.tool, row]));
  const topTools = usage.tools.slice(0, 10);
  const maxTool = Math.max(1, ...topTools.map((row) => row.count));
  const errorRate = usage.total ? Math.round((usage.failed / usage.total) * 100) : 0;
  const areas = Object.entries(
    MCP_TOOL_CATALOG.reduce<Record<string, McpToolSummary[]>>((groups, tool) => {
      (groups[tool.area] ??= []).push(tool);
      return groups;
    }, {}),
  );

  return (
    <div className="flex flex-1 flex-col p-4 pt-0">
      <div className="mt-4 mb-14">
        <StickyHeader>
          <PageTitle
            path={[{ label: 'admin', href: '/admin' }, { label: 'mcp' }]}
            meta={`${MCP_TOOL_CATALOG.length} tools · ${connections.length} ${connections.length === 1 ? 'conexión' : 'conexiones'}`}
          />
        </StickyHeader>

        <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
          El servidor MCP del sitio, en <code className="text-pcnGreen">{MCP_URL}</code>, le da a
          Claude (u otro agente) acceso de admin a todo lo que guarda el sitio, y le permite crear y
          editar eventos, anuncios y recomendaciones. Solo lo pueden conectar admins con la
          verificación en dos pasos activada. Cómo funciona por dentro:{' '}
          <Link href="/desarrollo#mcp" className="underline hover:text-pcnGreen">
            /desarrollo
          </Link>
          .
        </p>

        <RuledGrid className="mb-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          <Kpi
            label="invocaciones"
            value={usage.total}
            hint={`últimos ${USAGE_DAYS} días`}
            href="#log"
          />
          <Kpi
            label="errores"
            value={`${errorRate}%`}
            hint={`${usage.failed} fallidas`}
            href={logHref({ failed: true })}
            alert={usage.failed > 0}
          />
          <Kpi label="tiempo medio" value={formatMs(usage.avgDurationMs)} hint="por invocación" />
          <Kpi
            label="admins"
            value={usage.admins.length}
            hint={`usaron el MCP en ${USAGE_DAYS} días`}
          />
          <Kpi
            label="conexiones"
            value={connections.length}
            hint="activas"
            href="/admin/conexiones-mcp"
          />
          <Kpi
            label="última"
            value={usage.lastCallAt ? timeAgo(usage.lastCallAt) : '—'}
            hint="invocación"
          />
        </RuledGrid>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="conectar"
            command="cat ~/.mcp/clientes"
            id="conectar"
            className="lg:col-span-2"
          >
            <p className="mb-3 font-mono text-[11px] text-muted-foreground">
              Antes: activá la verificación en dos pasos en{' '}
              <Link href="/perfil" className="text-pcnGreen hover:underline">
                /perfil
              </Link>
              . Al aprobar la conexión vas a escribir un código de tu app de autenticación. Cada
              conexión actúa como vos y se puede revocar en{' '}
              <Link href="/admin/conexiones-mcp" className="text-pcnGreen hover:underline">
                /admin/conexiones-mcp
              </Link>
              .
            </p>
            <RuledGrid className="-mx-3 -mb-3 grid-cols-1 md:grid-cols-2 2xl:grid-cols-3">
              {MCP_CLIENT_GUIDES.map((client) => (
                <div key={client.id} className={cn(ruledCellClassName, 'min-w-0 p-3')}>
                  <h3 className="flex items-center justify-between gap-2 font-mono text-sm font-semibold">
                    {client.name}
                    <TableTag tone={STATUS[client.status].tone}>
                      {STATUS[client.status].label}
                    </TableTag>
                  </h3>
                  {client.steps.length > 0 && (
                    <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-xs text-muted-foreground marker:text-pcnGreen-600">
                      {client.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                  {client.snippet && <CommandSnippet {...client.snippet} />}
                  {client.note && (
                    <p className="mt-2 text-[11px] text-muted-foreground/80">{client.note}</p>
                  )}
                </div>
              ))}
            </RuledGrid>
          </Panel>

          <Panel title="uso" command={`invocaciones por día --last ${USAGE_DAYS}d`}>
            <DailyBars days={usage.daily} label="Invocaciones por día" unit="invocaciones" />
          </Panel>

          <Panel title="top tools" command={`sort invocaciones --last ${USAGE_DAYS}d | head`}>
            {topTools.length === 0 ? (
              <p className="py-4 text-center font-mono text-xs text-muted-foreground">
                todavía nadie usó el MCP
              </p>
            ) : (
              <ol className="space-y-1 font-mono text-[11px]">
                {topTools.map((row) => (
                  <li key={row.tool} className="flex items-center gap-2">
                    <Link
                      href={logHref({ tool: row.tool })}
                      className="w-40 shrink-0 truncate hover:text-pcnGreen"
                      title={`Ver las invocaciones de ${row.tool}`}
                    >
                      {row.tool}
                    </Link>
                    <span className="h-1.5 flex-1 bg-pcnGreen-100">
                      <span
                        className="block h-full bg-pcnGreen-600"
                        style={{ width: `${(row.count / maxTool) * 100}%` }}
                      />
                    </span>
                    <span className="w-10 shrink-0 text-right text-muted-foreground tabular-nums">
                      {row.count}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel title="clientes" command={`uniq -c clientes --last ${USAGE_DAYS}d`}>
            {usage.clients.length === 0 ? (
              <p className="py-4 text-center font-mono text-xs text-muted-foreground">sin datos</p>
            ) : (
              <ul className="-mx-3 -my-3 divide-y divide-pcnGreen/60 font-mono text-[11px]">
                {usage.clients.map((row) => (
                  <li key={row.client} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{row.client}</span>
                    <span className="text-muted-foreground tabular-nums">{row.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="admins" command={`uniq -c admins --last ${USAGE_DAYS}d`}>
            {usage.admins.length === 0 ? (
              <p className="py-4 text-center font-mono text-xs text-muted-foreground">sin datos</p>
            ) : (
              <ul className="-mx-3 -my-3 divide-y divide-pcnGreen/60 font-mono text-[11px]">
                {usage.admins.map((row) => (
                  <li key={row.userId ?? 'deleted'} className="flex items-center gap-2 px-3 py-1.5">
                    {row.userId && row.name ? (
                      <Link
                        href={`/perfil/${row.userId}`}
                        className="min-w-0 flex-1 truncate hover:text-pcnGreen"
                      >
                        {displayName(row.name)}
                      </Link>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        cuenta borrada
                      </span>
                    )}
                    <span className="text-muted-foreground tabular-nums">{row.count}</span>
                    {row.lastCallAt && (
                      <span className="w-20 shrink-0 text-right text-muted-foreground/70">
                        {timeAgo(row.lastCallAt)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="tools" command="ls /api/mcp/tools" id="tools" className="lg:col-span-2">
            <div className="-mx-3 -my-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>tool</TableHead>
                    <TableHead>qué hace</TableHead>
                    <TableHead>área</TableHead>
                    <TableHead>tipo</TableHead>
                    <TableHead className="text-right">usos {USAGE_DAYS}d</TableHead>
                    <TableHead className="text-right">errores</TableHead>
                    <TableHead className="text-right">tiempo medio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {areas.flatMap(([, tools]) =>
                    tools.map((tool) => {
                      const used = usesByTool.get(tool.name);
                      return (
                        <TableRow key={tool.name}>
                          <TableCell className="font-mono text-[11px]">
                            <Link
                              href={logHref({ tool: tool.name })}
                              className="hover:text-pcnGreen"
                            >
                              {tool.name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-xs">{tool.title}</TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {tool.area}
                          </TableCell>
                          <TableCell>
                            <KindTag tool={tool} />
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] tabular-nums">
                            {used?.count ?? 0}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right font-mono text-[11px] tabular-nums',
                              used?.failed ? 'text-red-400' : 'text-muted-foreground',
                            )}
                          >
                            {used?.failed ?? 0}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                            {used ? formatMs(used.avgDurationMs) : '—'}
                          </TableCell>
                        </TableRow>
                      );
                    }),
                  )}
                </TableBody>
              </Table>
            </div>
          </Panel>

          <Panel
            title="log"
            command={`tail -n ${LOG_LIMIT} mcp.log${filter.tool ? ` | grep ${filter.tool}` : ''}${filter.failed ? ' | grep error' : ''}`}
            id="log"
            className="lg:col-span-2"
            {...((filter.tool || filter.failed) && { href: logHref({}), linkLabel: 'ver todo' })}
          >
            <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="text-muted-foreground">
                Ids y nombres de argumentos de cada invocación, nunca lo que se leyó o escribió.
              </span>
              {!filter.failed && (
                <Link
                  href={logHref({ tool: filter.tool, failed: true })}
                  className="ml-auto text-pcnGreen-700 hover:text-pcnGreen"
                >
                  solo errores
                </Link>
              )}
            </div>
            {usage.log.length === 0 ? (
              <p className="py-4 text-center font-mono text-xs text-muted-foreground">
                no hay invocaciones
                {filter.tool || filter.failed ? ' con este filtro' : ' todavía'}
              </p>
            ) : (
              <div className="-mx-3 -mb-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>cuándo</TableHead>
                      <TableHead>admin</TableHead>
                      <TableHead>cliente</TableHead>
                      <TableHead>tool</TableHead>
                      <TableHead>argumentos</TableHead>
                      <TableHead>resultado</TableHead>
                      <TableHead className="text-right">duración</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usage.log.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell
                          className="font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
                          title={entry.createdAt.toISOString()}
                        >
                          {logTimeFormat.format(entry.createdAt)}
                        </TableCell>
                        <TableCell className="max-w-40 truncate text-xs">
                          {entry.user ? (
                            <Link href={`/perfil/${entry.user.id}`} className="hover:text-pcnGreen">
                              {displayName(entry.user.name)}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">cuenta borrada</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-32 truncate font-mono text-[11px] text-muted-foreground">
                          {entry.clientName ?? '—'}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] whitespace-nowrap">
                          <Link
                            href={logHref({ tool: entry.tool, failed: filter.failed })}
                            className={cn(
                              'hover:text-pcnGreen',
                              entry.kind === 'write' && 'text-amber-400',
                            )}
                          >
                            {entry.tool}
                          </Link>
                        </TableCell>
                        <TableCell
                          className="max-w-56 truncate font-mono text-[11px] text-muted-foreground"
                          title={formatArgs(entry.args)}
                        >
                          {formatArgs(entry.args) || '—'}
                        </TableCell>
                        <TableCell className="max-w-64 text-xs">
                          {entry.ok ? (
                            <TableTag tone="green">ok</TableTag>
                          ) : (
                            <span className="flex min-w-0 items-center gap-1.5">
                              <TableTag tone="danger">error</TableTag>
                              <span className="truncate text-red-400" title={entry.error ?? ''}>
                                {entry.error}
                              </span>
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                          {formatMs(entry.durationMs)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
