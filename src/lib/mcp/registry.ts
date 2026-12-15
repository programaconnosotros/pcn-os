import type { McpServer } from '@modelcontextprotocol/server';
import { runAsUser } from '@/lib/acting-user';
import { RATE_LIMITS, RateLimitError, consumeRateLimit } from '@/lib/rate-limit';
import { auditMcp } from '@/lib/oauth/audit';
import type { McpTool } from './define';
import { toolError, toolErrorFrom, toolJson, type ToolResult } from './output';
import { isMcpAuthExtra, mcpSession } from './session';
import { auditArgs, recordToolCall } from './usage';
import { adminTools } from './tools/admin';
import { announcementTools } from './tools/announcements';
import { contentTools } from './tools/content';
import { eventTools } from './tools/events';
import { jobOfferTools } from './tools/job-offers';
import { mediaTools } from './tools/media';
import { memberTools } from './tools/members';
import { newsTools } from './tools/news';
import { recommendationTools } from './tools/recommendations';
import { siteDataTools } from './tools/site-data';
import { socialPostTools } from './tools/social-posts';
import { workPlaceTools } from './tools/work-places';

/** Every tool of the MCP server. Add new ones here (docs/mcp.md says how to write one safely). */
export const MCP_TOOLS: McpTool[] = [
  ...eventTools,
  ...announcementTools,
  ...newsTools,
  ...recommendationTools,
  ...memberTools,
  ...contentTools,
  ...jobOfferTools,
  ...workPlaceTools,
  ...mediaTools,
  ...socialPostTools,
  ...siteDataTools,
  ...adminTools,
];

/**
 * Runs one tool call: as the token's admin (so server actions see their session), with errors
 * turned into safe messages, every result scrubbed of secrets and every write audited.
 */
const executeTool = async (
  tool: McpTool,
  args: Record<string, unknown>,
  extra: unknown,
): Promise<ToolResult> => {
  if (!isMcpAuthExtra(extra)) return toolError('No autorizado');
  const session = await mcpSession(extra);
  if (!session) return toolError('No autorizado');

  if (tool.kind === 'write') {
    const familyKey = `family:${extra.familyId}`;
    const notifies =
      typeof tool.notifies === 'function' ? await tool.notifies(args) : !!tool.notifies;
    const wait =
      consumeRateLimit(`mcpWrite:${familyKey}`, RATE_LIMITS.mcpWrite) ||
      (notifies ? consumeRateLimit(`mcpNotify:${familyKey}`, RATE_LIMITS.mcpNotify) : 0);
    if (wait > 0) {
      const limit = notifies ? 'mcpNotify' : 'mcpWrite';
      return toolErrorFrom(new RateLimitError(limit, wait), tool.name);
    }
  } else if (tool.sensitive) {
    // Private data leaving the site: who read what, so a leaked token leaves a trail.
    await auditMcp(`read ${tool.name}`, {
      userId: session.user.id,
      metadata: { ...auditArgs(args), familyId: extra.familyId },
    });
  }

  try {
    const result = await runAsUser(session, () => tool.handler(args, session));
    if (tool.kind === 'write') {
      await auditMcp(`tool ${tool.name}`, {
        userId: session.user.id,
        metadata: { ...auditArgs(args), familyId: extra.familyId, ok: true },
      });
    }
    return toolJson(result);
  } catch (error) {
    if (tool.kind === 'write') {
      await auditMcp(`tool ${tool.name} failed`, {
        userId: session.user.id,
        metadata: { ...auditArgs(args), familyId: extra.familyId, ok: false },
      });
    }
    return toolErrorFrom(error, tool.name);
  }
};

/** Runs one tool call (`executeTool`) and saves it to the usage log of /admin/mcp. */
export const runTool = async (
  tool: McpTool,
  args: Record<string, unknown>,
  extra: unknown,
): Promise<ToolResult> => {
  const started = performance.now();
  const result = await executeTool(tool, args, extra);
  if (isMcpAuthExtra(extra)) {
    await recordToolCall(tool, args, extra, result, performance.now() - started);
  }
  return result;
};

export const registerMcpTools = (server: McpServer) => {
  for (const tool of MCP_TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: {
          title: tool.title,
          readOnlyHint: tool.kind === 'read',
          destructiveHint: tool.kind === 'write' && !!tool.destructive,
          idempotentHint: tool.kind === 'read',
          openWorldHint: false,
        },
      },
      (args, ctx) => runTool(tool, args as Record<string, unknown>, ctx.http?.authInfo?.extra),
    );
  }
};
