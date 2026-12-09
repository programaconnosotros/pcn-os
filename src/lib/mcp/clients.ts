// How to connect each MCP client to the site's server, for /admin/mcp. Whether a client works
// depends on the callback it registers: src/lib/oauth/redirect-uris.ts only accepts Claude's own
// callbacks and loopback addresses at /callback or /oauth/callback. Keep `status` honest with
// that list: `supported` means the allowlist was written for it, `untested` that its callback
// fits the rules but nobody connected it yet, `unsupported` that the registration rejects it.

export const MCP_URL = 'https://programaconnosotros.com/api/mcp';
export const MCP_LOCAL_URL = 'https://pcn-website.localhost/api/mcp';

export type McpClientStatus = 'supported' | 'untested' | 'unsupported';

export type McpClientGuide = {
  id: string;
  name: string;
  status: McpClientStatus;
  steps: string[];
  /**
   * The redirect URIs the client registers, when known: clients.test.ts checks them against the
   * registration rules, so `status` can't drift from what the server accepts.
   */
  callbacks?: string[];
  /** A command or config to copy, if the client takes one. */
  snippet?: { label: string; code: string };
  note?: string;
};

export const MCP_CLIENT_GUIDES: McpClientGuide[] = [
  {
    id: 'claude-ai',
    name: 'claude.ai y Claude Desktop',
    status: 'supported',
    callbacks: ['https://claude.ai/api/mcp/auth_callback'],
    steps: [
      'Settings → Connectors → Add custom connector.',
      'Como URL, pegá la del servidor y tocá Add.',
      'Claude abre /oauth/autorizar: iniciá sesión, revisá que la dirección de retorno sea claude.ai, escribí un código de tu app de autenticación y tocá permitir();.',
    ],
    snippet: { label: 'URL', code: MCP_URL },
    note: 'El conector queda en tu cuenta de Claude: también aparece en la app del celular.',
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    status: 'supported',
    callbacks: ['http://localhost:54545/callback'],
    steps: [
      'Agregá el servidor con el comando de abajo.',
      'Dentro de Claude Code, corré /mcp, elegí pcn y después Authenticate.',
      'Se abre el navegador en /oauth/autorizar; la dirección de retorno es localhost.',
    ],
    snippet: {
      label: 'terminal',
      code: `claude mcp add --transport http pcn ${MCP_URL}`,
    },
    note: `En local, con pnpm dev, la URL es ${MCP_LOCAL_URL}.`,
  },
  {
    id: 'inspector',
    name: 'MCP Inspector',
    status: 'supported',
    callbacks: ['http://localhost:6274/oauth/callback'],
    steps: [
      'Abrí el inspector con el comando de abajo.',
      'Elegí Streamable HTTP, pegá la URL del servidor y conectá: el login de OAuth arranca solo.',
    ],
    snippet: { label: 'terminal', code: 'npx @modelcontextprotocol/inspector' },
    note: 'Sirve para probar las tools a mano, sin un agente en el medio.',
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    status: 'untested',
    callbacks: ['http://localhost:7777/oauth/callback'],
    steps: [
      'Agregá el servidor en ~/.gemini/settings.json.',
      'Dentro de Gemini CLI, corré /mcp auth pcn para iniciar el login.',
    ],
    snippet: {
      label: '~/.gemini/settings.json',
      code: JSON.stringify({ mcpServers: { pcn: { httpUrl: MCP_URL } } }, null, 2),
    },
    note: 'Usa http://localhost:7777/oauth/callback, que el servidor acepta.',
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    status: 'untested',
    steps: ['Agregá el servidor y hacé login con los comandos de abajo.'],
    snippet: {
      label: 'terminal',
      code: `codex mcp add pcn --url ${MCP_URL}\ncodex mcp login pcn`,
    },
    note: 'Recibe el login en un puerto local. Si el registro rechaza su callback, el error lo dice.',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    status: 'untested',
    callbacks: ['http://localhost:8787/callback'],
    steps: [
      'Agregá el servidor en ~/.cursor/mcp.json.',
      'En Settings → MCP, tocá Connect al lado de pcn.',
    ],
    snippet: {
      label: '~/.cursor/mcp.json',
      code: JSON.stringify({ mcpServers: { pcn: { url: MCP_URL } } }, null, 2),
    },
    note: 'Las versiones recientes usan http://localhost:8787/callback y pasan. Las que todavía usan cursor://… son rechazadas.',
  },
  {
    id: 'vscode',
    name: 'VS Code (Copilot)',
    status: 'unsupported',
    callbacks: ['http://127.0.0.1:33418/', 'https://vscode.dev/redirect'],
    steps: [],
    note: 'Su callback es http://127.0.0.1:33418/ (sin /callback) o vscode.dev/redirect: el registro los rechaza.',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    status: 'unsupported',
    callbacks: ['https://chatgpt.com/connector_platform_oauth_redirect'],
    steps: [],
    note: 'Su callback está en chatgpt.com, que no está en la lista de permitidos.',
  },
];
