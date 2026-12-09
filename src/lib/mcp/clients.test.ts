import { isAllowedRedirectUri } from '@/lib/oauth/redirect-uris';
import { MCP_CLIENT_GUIDES } from './clients';

// /admin/mcp tells admins which clients connect. These checks keep that in step with what the
// OAuth registration accepts (src/lib/oauth/redirect-uris.ts).

describe('MCP client guides', () => {
  it('has unique ids', () => {
    const ids = MCP_CLIENT_GUIDES.map((client) => client.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(MCP_CLIENT_GUIDES.filter((client) => client.status !== 'unsupported'))(
    'accepts every callback of $name',
    (client) => {
      for (const callback of client.callbacks ?? []) {
        expect(isAllowedRedirectUri(callback)).toBe(true);
      }
    },
  );

  it.each(MCP_CLIENT_GUIDES.filter((client) => client.status === 'unsupported'))(
    'rejects every callback of $name, which the page lists as unsupported',
    (client) => {
      expect(client.callbacks?.length).toBeGreaterThan(0);
      for (const callback of client.callbacks ?? []) {
        expect(isAllowedRedirectUri(callback)).toBe(false);
      }
    },
  );

  it('tells how to connect every client that can, and why the others cannot', () => {
    for (const client of MCP_CLIENT_GUIDES) {
      if (client.status === 'unsupported') expect(client.note).toBeTruthy();
      else expect(client.steps.length).toBeGreaterThan(0);
    }
  });
});
