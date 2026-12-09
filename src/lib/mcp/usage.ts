import prisma from '@/lib/prisma';
import type { Prisma } from '@/generated/prisma/client';
import type { McpTool } from './define';
import type { ToolResult } from './output';
import type { McpAuthExtra } from './session';

// Every call to an MCP tool, for /admin/mcp: which tools get used, by whom, through which client,
// how long they take and why they fail. Only ids and argument names are kept (`auditArgs`), never
// what the tool read or wrote. The security trail stays in AppLog (src/lib/oauth/audit.ts).

/** Ids and field names of a call: never the content itself. */
export const auditArgs = (args: Record<string, unknown>) => ({
  ...(typeof args.id === 'string' && { id: args.id }),
  ...(typeof args.kind === 'string' && { kind: args.kind }),
  fields: Object.keys(args).filter((key) => key !== 'id'),
});

const MAX_ERROR_CHARS = 300;

/**
 * Saves one call. Never throws: losing a row of the usage log must not break the tool call.
 * `result` is what the client got, so a failed call keeps the same safe message it saw.
 */
export const recordToolCall = async (
  tool: Pick<McpTool, 'name' | 'kind'>,
  args: Record<string, unknown>,
  extra: McpAuthExtra,
  result: ToolResult,
  durationMs: number,
) => {
  try {
    await prisma.mcpToolCall.create({
      data: {
        tool: tool.name,
        kind: tool.kind,
        ok: !result.isError,
        error: result.isError
          ? (result.content[0]?.text ?? '').slice(0, MAX_ERROR_CHARS) || null
          : null,
        durationMs: Math.max(0, Math.round(durationMs)),
        args: auditArgs(args) as Prisma.InputJsonValue,
        userId: extra.userId,
        familyId: extra.familyId,
        clientName: extra.clientName ?? null,
      },
    });
  } catch (error) {
    console.error(
      'Failed to record the MCP tool call:',
      error instanceof Error ? error.message : error,
    );
  }
};

const DAY_MS = 86_400_000;
const TZ = 'America/Argentina/Buenos_Aires';
/** The window of the stats on /admin/mcp. */
export const USAGE_DAYS = 30;
/** Rows of the invocation log on /admin/mcp. */
export const LOG_LIMIT = 100;

export type McpLogFilter = { tool?: string; failed?: boolean };

/** Calls per local day for the last USAGE_DAYS days, oldest first, with 0 for the empty days. */
const dailyCalls = async (since: Date, now: Date) => {
  const rows = await prisma.$queryRaw<{ day: string; count: number }[]>`
    SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
           count(*)::int AS count
    FROM "McpToolCall" WHERE "createdAt" >= ${since} GROUP BY 1`;
  const byDay = new Map(rows.map((row) => [row.day, row.count]));
  const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
  return Array.from({ length: USAGE_DAYS }, (_, index) => {
    const day = new Date(now.getTime() - (USAGE_DAYS - 1 - index) * DAY_MS);
    return { day, count: byDay.get(localDay.format(day)) ?? 0 };
  });
};

/**
 * Everything /admin/mcp shows about usage: totals and breakdowns for the last USAGE_DAYS days and
 * the latest calls (optionally only one tool's, or only the failed ones). Admin-only and changes
 * with every call, so it isn't cached.
 */
export const getMcpUsage = async (filter: McpLogFilter = {}, now = new Date()) => {
  const since = new Date(now.getTime() - USAGE_DAYS * DAY_MS);
  const window = { createdAt: { gte: since } };

  const [total, failed, duration, byTool, failedByTool, byClient, byUser, daily, log, lastCall] =
    await Promise.all([
      prisma.mcpToolCall.count({ where: window }),
      prisma.mcpToolCall.count({ where: { ...window, ok: false } }),
      prisma.mcpToolCall.aggregate({ where: window, _avg: { durationMs: true } }),
      prisma.mcpToolCall.groupBy({
        by: ['tool'],
        where: window,
        _count: { _all: true },
        _avg: { durationMs: true },
      }),
      prisma.mcpToolCall.groupBy({
        by: ['tool'],
        where: { ...window, ok: false },
        _count: { _all: true },
      }),
      prisma.mcpToolCall.groupBy({
        by: ['clientName'],
        where: window,
        _count: { _all: true },
      }),
      prisma.mcpToolCall.groupBy({
        by: ['userId'],
        where: window,
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      dailyCalls(since, now),
      prisma.mcpToolCall.findMany({
        where: {
          ...(filter.tool && { tool: filter.tool }),
          ...(filter.failed && { ok: false }),
        },
        orderBy: { createdAt: 'desc' },
        take: LOG_LIMIT,
        select: {
          id: true,
          tool: true,
          kind: true,
          ok: true,
          error: true,
          durationMs: true,
          args: true,
          clientName: true,
          createdAt: true,
          user: { select: { id: true, name: true } },
        },
      }),
      prisma.mcpToolCall.findFirst({
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

  const userIds = byUser.flatMap((row) => (row.userId ? [row.userId] : []));
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(users.map((user) => [user.id, user.name]));
  const failures = new Map(failedByTool.map((row) => [row.tool, row._count._all]));
  const byCount = <T extends { count: number }>(a: T, b: T) => b.count - a.count;

  return {
    total,
    failed,
    avgDurationMs: Math.round(duration._avg.durationMs ?? 0),
    lastCallAt: lastCall?.createdAt ?? null,
    daily,
    tools: byTool
      .map((row) => ({
        tool: row.tool,
        count: row._count._all,
        failed: failures.get(row.tool) ?? 0,
        avgDurationMs: Math.round(row._avg.durationMs ?? 0),
      }))
      .sort(byCount),
    clients: byClient
      .map((row) => ({ client: row.clientName ?? 'desconocido', count: row._count._all }))
      .sort(byCount),
    admins: byUser
      .map((row) => ({
        userId: row.userId,
        name: (row.userId && names.get(row.userId)) || null,
        count: row._count._all,
        lastCallAt: row._max.createdAt,
      }))
      .sort(byCount),
    log,
  };
};

export type McpUsage = Awaited<ReturnType<typeof getMcpUsage>>;
export type McpLogEntry = McpUsage['log'][number];
