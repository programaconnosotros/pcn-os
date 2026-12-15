import { randomUUID } from 'node:crypto';
import prisma from '@/lib/prisma';
import { resetRateLimits } from '@/lib/rate-limit';
import { quickUser, uid } from '@/test/db/actions-fixtures';
import { hashSecret, newSecret } from '@/lib/oauth/crypto';
import { OAUTH_TTL } from '@/lib/oauth/config';
import sharp from 'sharp';
import { S3_BUCKET, publicFileUrl, s3Client } from '@/lib/s3';
import { safeFetch } from '@/lib/safe-fetch';
import { handleMcpRequest } from './handler';
import { MCP_TOOLS } from './registry';
import { getMcpUsage } from './usage';

// The MCP endpoint end to end against real Postgres: authentication, the Origin check, every read
// tool (with secrets planted in the database that must never come out) and the writes.

const ORIGIN = 'http://localhost:3000';
const RESOURCE = `${ORIGIN}/api/mcp`;

jest.mock('@/lib/youtube-metadata', () => ({
  fetchYoutubeMetadata: jest.fn(async () => ({
    channel: 'Canal de prueba',
    durationSeconds: 754,
    publishedAt: new Date('2026-10-01T00:00:00.000Z'),
  })),
}));

// Announcing an event emails every member: nothing leaves the test.
jest.mock('@/lib/email', () => ({
  ...jest.requireActual('@/lib/email'),
  sendEmails: jest.fn(async () => 0),
}));
// react-email loads its renderer with a dynamic import, which Jest can't run without a flag.
jest.mock('@react-email/render', () => ({ render: jest.fn(async () => '<html></html>') }));

// The bucket, in memory, behind the real S3 client: every command the site sends lands here, keyed
// by the bucket and key it names, so a form signed for one key and a check of another can't agree.
const bucket = new Map<string, { body: Buffer; contentType: string }>();
const at = (Bucket: string, Key: string) => `${Bucket}/${Key}`;
const s3Error = (name: string, status: number) =>
  Object.assign(new Error('UnknownError'), { name, $metadata: { httpStatusCode: status } });

jest.spyOn(s3Client, 'send').mockImplementation((async (command: {
  constructor: { name: string };
  input: Record<string, any>;
}) => {
  const { Bucket, Key } = command.input;
  switch (command.constructor.name) {
    case 'PutObjectCommand':
      bucket.set(at(Bucket, Key), {
        body: command.input.Body,
        contentType: command.input.ContentType,
      });
      return {};
    case 'HeadObjectCommand': {
      const object = bucket.get(at(Bucket, Key));
      if (!object) throw s3Error('NotFound', 404);
      return { ContentLength: object.body.length, ContentType: object.contentType };
    }
    case 'GetObjectCommand': {
      const object = bucket.get(at(Bucket, Key));
      if (!object) throw s3Error('NoSuchKey', 404);
      return { Body: { transformToByteArray: async () => new Uint8Array(object.body) } };
    }
    case 'DeleteObjectsCommand':
      command.input.Delete.Objects.forEach(({ Key: key }: { Key: string }) =>
        bucket.delete(at(Bucket, key)),
      );
      return {};
    default:
      throw new Error(`S3 de prueba: ${command.constructor.name} no está simulado`);
  }
}) as never);

const stored = (key: string) => bucket.has(at(S3_BUCKET, key));

/**
 * What S3 does with a presigned POST: the bucket comes from the form's URL, the key and the
 * Content-Type from its fields (which the signed policy pins), and the file is the last part.
 */
const postToS3 = (upload: { url: string; fields: Record<string, string> }, file: Buffer) => {
  const { hostname } = new URL(upload.url);
  const formBucket = hostname.split('.s3')[0];
  const { key, 'Content-Type': contentType, Policy } = upload.fields;
  const policy = JSON.parse(Buffer.from(Policy, 'base64').toString());
  expect(policy.conditions).toContainEqual({ key });
  expect(policy.conditions).toContainEqual({ bucket: formBucket });
  bucket.set(at(formBucket, key), { body: file, contentType });
  return 204;
};

jest.mock('@/lib/safe-fetch', () => ({ safeFetch: jest.fn() }));

const pngFile = () =>
  sharp({ create: { width: 12, height: 8, channels: 3, background: '#04f4be' } })
    .png()
    .toBuffer();

/** Planted in every secret column; no tool output may contain any of them. */
const CANARY = `canary-${uid()}`;

const mcpAdmin = async () => {
  const admin = await quickUser({ role: 'ADMIN', name: `Admin ${uid()}` });
  return prisma.user.update({
    where: { id: admin.id },
    data: {
      twoFactorEnabledAt: new Date(),
      twoFactorSecret: `${CANARY}-totp`,
      twoFactorRecoveryCodes: [`${CANARY}-recovery`],
      password: `${CANARY}-password-hash`,
    },
  });
};

/** A connection for `userId`, made straight in the database. Returns its access token. */
const connect = async (userId: string, overrides: { resource?: string } = {}) => {
  const client = await prisma.oAuthClient.create({
    data: { name: 'Claude', redirectUris: ['http://localhost:3000/callback'] },
  });
  const accessToken = newSecret();
  await prisma.oAuthToken.create({
    data: {
      accessTokenHash: hashSecret(accessToken),
      refreshTokenHash: hashSecret(newSecret()),
      familyId: randomUUID(),
      clientId: client.id,
      userId,
      resource: overrides.resource ?? RESOURCE,
      accessExpiresAt: new Date(Date.now() + OAUTH_TTL.accessSeconds * 1000),
      refreshExpiresAt: new Date(Date.now() + OAUTH_TTL.refreshSeconds * 1000),
    },
  });
  return accessToken;
};

let requestId = 0;

const rpc = (
  method: string,
  params: Record<string, unknown>,
  { token, origin }: { token?: string; origin?: string } = {},
) =>
  handleMcpRequest(
    new Request(RESOURCE, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...(token && { authorization: `Bearer ${token}` }),
        ...(origin && { origin }),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }),
    }),
  );

/** The JSON-RPC message of a response, whether it came as JSON or as one SSE event. */
const message = async (response: Response) => {
  const text = await response.text();
  if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
    const data = text
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('');
    return JSON.parse(data);
  }
  return JSON.parse(text);
};

const callTool = async (token: string, name: string, args: Record<string, unknown> = {}) => {
  const response = await rpc('tools/call', { name, arguments: args }, { token });
  const body = await message(response);
  if (body.error) throw new Error(`${name}: ${JSON.stringify(body.error)}`);
  const text: string = body.result.content[0].text;
  return { text, isError: !!body.result.isError, json: () => JSON.parse(text) };
};

beforeEach(() => resetRateLimits());

describe('authentication', () => {
  it('asks for a token, pointing at the protected resource metadata', async () => {
    const response = await rpc('tools/list', {});
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain(
      `resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/mcp"`,
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects unknown, revoked and other-resource tokens', async () => {
    const admin = await mcpAdmin();
    expect((await rpc('tools/list', {}, { token: newSecret() })).status).toBe(401);

    const otherResource = await connect(admin.id, { resource: 'https://evil.example/api/mcp' });
    expect((await rpc('tools/list', {}, { token: otherResource })).status).toBe(401);

    const revoked = await connect(admin.id);
    await prisma.oAuthToken.updateMany({
      where: { accessTokenHash: hashSecret(revoked) },
      data: { revokedAt: new Date() },
    });
    expect((await rpc('tools/list', {}, { token: revoked })).status).toBe(401);
  });

  it('rejects the token of someone who is no longer an admin', async () => {
    const admin = await mcpAdmin();
    const token = await connect(admin.id);
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'REGULAR' } });
    expect((await rpc('tools/list', {}, { token })).status).toBe(401);
  });

  it('rejects cross-origin browser requests', async () => {
    const admin = await mcpAdmin();
    const token = await connect(admin.id);
    const response = await rpc('tools/list', {}, { token, origin: 'https://evil.example' });
    expect(response.status).toBe(403);
    expect((await rpc('tools/list', {}, { token, origin: ORIGIN })).status).toBe(200);
  });

  it('turns off with the kill switch', async () => {
    process.env.MCP_ENABLED = 'false';
    try {
      expect((await rpc('tools/list', {})).status).toBe(404);
    } finally {
      delete process.env.MCP_ENABLED;
    }
  });
});

describe('tools', () => {
  let token: string;
  let adminId: string;

  beforeAll(async () => {
    const admin = await mcpAdmin();
    adminId = admin.id;
    token = await connect(admin.id);
  });

  it('lists every tool with read-only and destructive hints', async () => {
    const body = await message(await rpc('tools/list', {}, { token }));
    const tools: { name: string; annotations: Record<string, boolean> }[] = body.result.tools;
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      MCP_TOOLS.map((tool) => tool.name).sort(),
    );
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]));
    expect(byName.list_events.readOnlyHint).toBe(true);
    expect(byName.create_event.readOnlyHint).toBe(false);
    expect(byName.delete_announcement.destructiveHint).toBe(true);
  });

  it('has unique tool names', () => {
    const names = MCP_TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('never returns a secret from any read tool', async () => {
    // Secrets in every place a careless select could reach.
    const member = await quickUser({ name: `Canario ${uid()}` });
    await prisma.user.update({
      where: { id: member.id },
      data: { password: `${CANARY}-member-hash`, twoFactorSecret: `${CANARY}-member-totp` },
    });
    await prisma.pushSubscription.create({
      data: {
        userId: member.id,
        endpoint: `https://push.example/${CANARY}`,
        p256dh: `${CANARY}-p256dh`,
        auth: `${CANARY}-auth`,
      },
    });
    const event = await prisma.event.create({
      data: {
        name: `Evento ${uid()}`,
        description: 'Un evento para probar el MCP',
        date: new Date(Date.now() + 7 * 86400000),
        isOnline: true,
        createdById: adminId,
      },
    });
    await prisma.eventRegistration.create({ data: { eventId: event.id, userId: member.id } });
    await prisma.advice.create({ data: { authorId: member.id, content: `Consejo ${uid()}` } });
    const category = await prisma.forumCategory.create({
      data: { slug: `mcp-${uid()}`, name: 'MCP', description: 'Categoría de prueba' },
    });
    const post = await prisma.forumPost.create({
      data: {
        title: 'Un tema',
        content: 'Texto del tema',
        authorId: member.id,
        categoryId: category.id,
      },
    });

    const argsFor = (name: string) => {
      if (name === 'get_event') return { id: event.id };
      if (name === 'get_event_registrations') return { eventId: event.id, includeCancelled: true };
      if (name === 'get_member') return { id: member.id };
      if (name === 'search_site') return { query: 'Canario' };
      if (name === 'get_forum_post') return { id: post.id };
      return {};
    };

    const outputs: string[] = [];
    for (const tool of MCP_TOOLS.filter((candidate) => candidate.kind === 'read')) {
      const result = await callTool(token, tool.name, argsFor(tool.name));
      expect([tool.name, result.isError, result.text.slice(0, 200)]).toEqual([
        tool.name,
        false,
        expect.any(String),
      ]);
      outputs.push(result.text);
    }
    const all = outputs.join('\n');
    expect(all).not.toContain(CANARY);
    for (const key of ['"password"', '"twoFactorSecret"', '"twoFactorRecoveryCodes"', '"p256dh"'])
      expect(all).not.toContain(key);
    // But the private data an admin needs is there.
    const registrations = JSON.parse(
      (await callTool(token, 'get_event_registrations', { eventId: event.id })).text,
    );
    expect(registrations.registrations[0].user.email).toBe(member.email);

    // Other test files expect only the forum categories the migration created.
    await prisma.forumPost.delete({ where: { id: post.id } });
    await prisma.forumCategory.delete({ where: { id: category.id } });
  });

  it('returns a null author for a forum thread with no user, inventing no name', async () => {
    const post = await prisma.forumPost.create({
      data: {
        title: 'Tema sin autor',
        content: 'Texto del tema',
        categoryId: 'forum-cat-general',
        extractedId: `auto-${uid()}`,
        extractedMember: 'Alguien de WhatsApp',
      },
    });

    const result = await callTool(token, 'get_forum_post', { id: post.id });
    expect(result.isError).toBe(false);
    expect(result.json().author).toBeNull();
    const list = await callTool(token, 'list_forum_posts', {});
    expect(list.json().items.find((item: { id: string }) => item.id === post.id).author).toBeNull();
    await prisma.forumPost.delete({ where: { id: post.id } });
  });

  it('reports a missing row as a tool error, not a crash', async () => {
    const result = await callTool(token, 'get_event', { id: 'no-such-event' });
    expect(result).toMatchObject({ isError: true, text: 'Evento no encontrado' });
  });

  it('rejects invalid arguments', async () => {
    const body = await message(
      await rpc('tools/call', { name: 'list_events', arguments: { limit: 5000 } }, { token }),
    );
    expect(JSON.stringify(body)).toMatch(/limit|too_big|Invalid/i);
  });

  it('creates, edits, publishes and deletes an announcement, and audits each write', async () => {
    const created = await callTool(token, 'create_announcement', {
      title: 'Anuncio desde Claude',
      content: 'Un anuncio que se creó con el servidor MCP.',
      category: 'noticia',
      published: false,
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    expect(await prisma.announcement.findUnique({ where: { id } })).toMatchObject({
      authorId: adminId,
      published: false,
    });

    const updated = await callTool(token, 'update_announcement', { id, published: true });
    expect(updated.json().updated).toEqual(['published']);
    expect(await prisma.announcement.findUnique({ where: { id } })).toMatchObject({
      title: 'Anuncio desde Claude',
      published: true,
    });

    const toEvent = await callTool(token, 'update_announcement', { id, category: 'evento' });
    expect(toEvent).toMatchObject({ isError: true });
    expect(toEvent.text).toContain('eventId');
    expect(await prisma.announcement.findUnique({ where: { id } })).toMatchObject({
      category: 'noticia',
    });

    expect((await callTool(token, 'delete_announcement', { id })).isError).toBe(false);
    expect(await prisma.announcement.findUnique({ where: { id } })).toBeNull();

    const audit = await prisma.appLog.findMany({
      where: { userId: adminId, message: { startsWith: '[mcp] tool' } },
      select: { message: true, metadata: true },
    });
    expect(audit.map((row) => row.message)).toEqual(
      expect.arrayContaining([
        '[mcp] tool create_announcement',
        '[mcp] tool update_announcement',
        '[mcp] tool delete_announcement',
      ]),
    );
    // The audit keeps ids and field names, never the text.
    expect(audit.map((row) => row.metadata).join()).not.toContain('Un anuncio que se creó');
  });

  it('publishes, lists, edits and deletes a news item with a markdown body', async () => {
    const body =
      'Salió algo **importante**:\n\n- uno\n- dos\n\n[Leer más](https://example.com/nota)';
    const created = await callTool(token, 'create_news', {
      title: 'Noticia desde Claude',
      body,
      sourceUrl: 'https://example.com/nota',
      sourceName: 'Example',
      published: false,
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    expect(await prisma.news.findUnique({ where: { id } })).toMatchObject({
      authorId: adminId,
      body,
      published: false,
    });

    const drafts = await callTool(token, 'list_news', { published: false });
    expect(drafts.json().items.map((item: { id: string }) => item.id)).toContain(id);

    const updated = await callTool(token, 'update_news', { id, published: true });
    expect(updated.json().updated).toEqual(['published']);
    expect(await prisma.news.findUnique({ where: { id } })).toMatchObject({
      title: 'Noticia desde Claude',
      sourceName: 'Example',
      published: true,
    });

    const badSource = await callTool(token, 'update_news', {
      id,
      sourceUrl: 'javascript:alert(1)',
    });
    expect(badSource.isError).toBe(true);

    expect((await callTool(token, 'delete_news', { id })).isError).toBe(false);
    expect(await prisma.news.findUnique({ where: { id } })).toBeNull();
  });

  it('imports a job offer once per link and closes it by url', async () => {
    const url = `https://jobs.example.com/silver/${uid()}`;
    const args = {
      title: 'Full-stack engineer',
      company: 'Bowery',
      sourceName: 'Silver.dev',
      url,
      modality: 'hybrid',
      location: 'Buenos Aires',
      tags: ['full-stack'],
      summary: 'Producto B2B en Next.js y Go; equipo chico, mucha autonomía.',
    };
    const created = await callTool(token, 'create_job_offer', args);
    expect(created.isError).toBe(false);
    const { id, created: isNew } = created.json();
    expect(isNew).toBe(true);
    expect(await prisma.jobOffers.findUnique({ where: { id } })).toMatchObject({
      imported: true,
      sourceName: 'Silver.dev',
      modality: 'hibrido',
      latamFriendly: 'unknown',
      authorId: adminId,
    });

    const duplicate = await callTool(token, 'create_job_offer', args);
    expect(duplicate.json()).toMatchObject({ id, created: false });

    const listed = await callTool(token, 'list_job_offers', {});
    expect(listed.json().items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id, sourceUrl: url, imported: true })]),
    );

    expect((await callTool(token, 'close_job_offer', {})).isError).toBe(true);
    const closed = await callTool(token, 'close_job_offer', { url });
    expect(closed.json()).toMatchObject({ id, available: false, alreadyClosed: false });
    expect((await prisma.jobOffers.findUniqueOrThrow({ where: { id } })).closedAt).not.toBeNull();
  });

  it('adds, edits and deletes a place to work', async () => {
    const created = await callTool(token, 'create_work_place', {
      name: `Café MCP ${uid()}`,
      city: 'Tucumán',
      wifi: 5,
      plugs: 4,
      calls: 3,
      notes: 'Buen café.',
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    expect(await prisma.workPlace.findUnique({ where: { id } })).toMatchObject({
      authorId: adminId,
      city: 'Tucumán',
      foodQuality: null,
    });

    const updated = await callTool(token, 'update_work_place', { id, wifi: 2, foodQuality: 4 });
    expect(updated.json().updated).toEqual(['wifi', 'foodQuality']);
    expect(await prisma.workPlace.findUnique({ where: { id } })).toMatchObject({
      wifi: 2,
      foodQuality: 4,
      notes: 'Buen café.',
    });

    const badMaps = await callTool(token, 'update_work_place', {
      id,
      googleMapsUrl: 'https://evil.example/maps',
    });
    expect(badMaps.isError).toBe(true);

    expect((await callTool(token, 'delete_work_place', { id })).isError).toBe(false);
    expect(await prisma.workPlace.findUnique({ where: { id } })).toBeNull();
  });

  it('creates and edits an online event', async () => {
    const created = await callTool(token, 'create_event', {
      name: `Meetup MCP ${uid()}`,
      description: 'Un meetup virtual creado desde Claude.',
      date: '2020-01-10T19:00:00-03:00',
      isOnline: true,
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    const event = await prisma.event.findUnique({
      where: { id },
      include: { organizers: true },
    });
    expect(event?.organizers.map((organizer) => organizer.userId)).toEqual([adminId]);

    const updated = await callTool(token, 'update_event', { id, capacity: 40 });
    expect(updated.isError).toBe(false);
    expect(await prisma.event.findUnique({ where: { id } })).toMatchObject({
      capacity: 40,
      description: 'Un meetup virtual creado desde Claude.',
    });
  });

  it('creates a draft, publishes it and announces it once', async () => {
    // Someone besides the admin, to receive the announcement.
    await quickUser();
    const date = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const created = await callTool(token, 'create_event', {
      name: `Borrador MCP ${uid()}`,
      description: 'Un evento que arranca como borrador.',
      date,
      isOnline: true,
      draft: true,
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    expect(await prisma.event.findUnique({ where: { id } })).toMatchObject({
      publishedAt: null,
      announcedAt: null,
    });
    const drafts = await callTool(token, 'list_events', { drafts: 'only', search: 'Borrador MCP' });
    expect(drafts.json().items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id, draft: true })]),
    );

    // A draft can't be announced.
    expect((await callTool(token, 'announce_event', { id })).isError).toBe(true);

    const published = await callTool(token, 'set_event_draft', { id, draft: false });
    expect(published.json()).toMatchObject({ draft: false, canAnnounce: true });
    expect(await prisma.notification.count({ where: { metadata: { contains: id } } })).toBe(0);

    const announced = await callTool(token, 'announce_event', { id });
    expect(announced.isError).toBe(false);
    expect((await prisma.event.findUnique({ where: { id } }))?.announcedAt).toBeInstanceOf(Date);
    expect(
      await prisma.notification.count({ where: { metadata: { contains: id } } }),
    ).toBeGreaterThan(0);

    const again = await callTool(token, 'announce_event', { id });
    expect(again.isError).toBe(true);
    expect(again.text).toContain('ya se anunció');

    const backToDraft = await callTool(token, 'set_event_draft', { id, draft: true });
    expect(backToDraft.json()).toMatchObject({ draft: true, canAnnounce: false });
    expect((await prisma.event.findUnique({ where: { id } }))?.publishedAt).toBeNull();
  });

  it('explains what an in-person event is missing', async () => {
    const result = await callTool(token, 'create_event', {
      name: 'Evento presencial',
      description: 'Le faltan los datos del lugar.',
      date: '2020-01-10T19:00:00-03:00',
    });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('ciudad');
  });

  it('recommends a talk video, already approved', async () => {
    const videoId = `m${uid()}${uid()}`.slice(0, 11);
    const result = await callTool(token, 'recommend', {
      kind: 'VIDEO',
      url: `https://www.youtube.com/watch?v=${videoId}`,
      title: 'Una charla recomendada desde Claude',
      author: 'Alguien',
      description: 'De qué trata la charla',
      isTalk: true,
    });
    expect(result.isError).toBe(false);
    expect(result.json().status).toBe('APPROVED');
    const item = await prisma.recommendation.findFirst({ where: { kind: 'VIDEO', slug: videoId } });
    expect(item).toMatchObject({
      isTalk: true,
      description: 'De qué trata la charla',
      source: 'Canal de prueba',
      submittedById: adminId,
    });

    const updated = await callTool(token, 'update_recommendation', {
      id: item!.id,
      author: 'Otra persona',
      description: 'Otro resumen',
    });
    expect(updated.isError).toBe(false);
    expect(await prisma.recommendation.findUnique({ where: { id: item!.id } })).toMatchObject({
      author: 'Otra persona',
      description: 'Otro resumen',
      title: 'Una charla recomendada desde Claude',
      isTalk: true,
    });

    // A video has no ISBN: saying so beats dropping it silently.
    const unused = await callTool(token, 'update_recommendation', {
      id: item!.id,
      isbn: '0132350882',
    });
    expect(unused.isError).toBe(true);
    expect(unused.text).toContain('VIDEO no usa isbn');
  });

  it('uploads files from a URL or base64 and uses them in an event and the gallery', async () => {
    const png = await pngFile();
    jest.mocked(safeFetch).mockResolvedValue({
      ok: true,
      status: 200,
      body: png,
      headers: new Headers(),
      url: 'https://cdn.example.com/flyer.png',
    });
    const fromUrl = await callTool(token, 'upload_file', {
      url: 'https://cdn.example.com/flyer.png',
    });
    expect(fromUrl.isError).toBe(false);
    const flyer = fromUrl.json();
    expect(flyer).toMatchObject({ contentType: 'image/png', kind: 'image', width: 12, height: 8 });
    expect(flyer.url).toBe(publicFileUrl(flyer.id));

    const fromBase64 = await callTool(token, 'upload_file', { base64: png.toString('base64') });
    const logo = fromBase64.json();

    expect((await callTool(token, 'upload_file', {})).text).toBe(
      'Pasá url o base64, uno de los dos',
    );
    const notImage = await callTool(token, 'upload_file', {
      base64: Buffer.from('<svg/>').toString('base64'),
    });
    expect(notImage).toMatchObject({
      isError: true,
      text: 'Solo se pueden subir imágenes (JPG, PNG, WebP, GIF) o PDF',
    });

    const form = (
      await callTool(token, 'create_upload_form', { contentType: 'application/pdf' })
    ).json();
    expect(form.id).toMatch(/^media\/.+\.pdf$/);
    expect(form.upload.fields.key).toBe(form.id);
    expect(form.curl).toContain(`-F 'key=${form.id}'`);
    expect(form.curl).toContain(`-F 'file=@<ruta-del-archivo>' '${form.upload.url}'`);

    const created = await callTool(token, 'create_event', {
      name: `Con flyer ${uid()}`,
      description: 'Un evento con flyer subido por Claude.',
      date: '2020-01-10T19:00:00-03:00',
      isOnline: true,
      flyerImages: [flyer.id],
      sponsors: [{ name: 'Acme', logo: logo.id }],
    });
    expect(created.isError).toBe(false);
    const { id } = created.json();
    const event = await prisma.event.findUniqueOrThrow({
      where: { id },
      select: { flyerImages: true, sponsors: { select: { logo: true } } },
    });
    expect(event).toEqual({ flyerImages: [flyer.url], sponsors: [{ logo: logo.url }] });

    // The flyers it already had come back as they are, next to a new one.
    const updated = await callTool(token, 'update_event', {
      id,
      flyerImages: [flyer.url, logo.id],
    });
    expect(updated.json().updated).toEqual(['flyerImages']);
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id }, select: { flyerImages: true } }))
        .flyerImages,
    ).toEqual([flyer.url, logo.url]);
    const outside = await callTool(token, 'update_event', {
      id,
      flyerImages: ['https://evil.example/x.png'],
    });
    expect(outside.isError).toBe(true);
    expect(outside.text).toContain('subilo primero con upload_file');

    const photo = await callTool(token, 'add_gallery_photo', {
      image: flyer.id,
      takenAt: '2020-01-10T21:00:00-03:00',
      eventId: id,
      cover: true,
    });
    expect(photo.isError).toBe(false);
    const { id: photoId, path } = photo.json();
    expect(path).toBe(`/galeria/${photoId}`);
    expect(await prisma.galleryItem.findUniqueOrThrow({ where: { id: photoId } })).toMatchObject({
      eventId: id,
      status: 'APPROVED',
      uploadedById: adminId,
      mimeType: 'image/webp',
    });
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id }, select: { coverPhotoId: true } }))
        .coverPhotoId,
    ).toBe(photoId);
    // The upload is still there for other uses.
    expect(stored(flyer.id)).toBe(true);
  });

  it('takes a file posted to S3 with the upload form, by id and by url, in every tool', async () => {
    const png = await pngFile();
    const formFor = async () =>
      (await callTool(token, 'create_upload_form', { contentType: 'image/png' })).json();
    const form = await formFor();
    expect(form.url).toBe(publicFileUrl(form.id));

    const created = await callTool(token, 'create_event', {
      name: `Flyer por formulario ${uid()}`,
      description: 'Un evento con flyer subido directo a S3.',
      date: '2020-02-10T19:00:00-03:00',
      isOnline: true,
    });
    const { id } = created.json();

    // Before the POST the file isn't there, and the error says where it looked.
    const early = await callTool(token, 'update_event', { id, flyerImages: [form.id] });
    expect(early.isError).toBe(true);
    expect(early.text).toContain(
      `${form.id} no existe en el storage del sitio (bucket ${S3_BUCKET}`,
    );

    expect(postToS3(form.upload, png)).toBe(204);

    const flyers = async () =>
      (await prisma.event.findUniqueOrThrow({ where: { id }, select: { flyerImages: true } }))
        .flyerImages;
    const byId = await callTool(token, 'update_event', { id, flyerImages: [form.id] });
    expect(byId.text).not.toContain('no existe');
    expect(byId.json().updated).toEqual(['flyerImages']);
    expect(await flyers()).toEqual([form.url]);

    const second = await formFor();
    postToS3(second.upload, png);
    const byUrl = await callTool(token, 'update_event', { id, flyerImages: [second.url] });
    expect(byUrl.isError).toBe(false);
    expect(await flyers()).toEqual([second.url]);

    const post = await callTool(token, 'create_social_post', {
      channel: 'INSTAGRAM_POST',
      title: `Por formulario ${uid()}`,
      text: 'Con imágenes subidas directo a S3',
      images: [form.id, second.url],
    });
    expect(post.isError).toBe(false);
    expect(post.json().images).toEqual([form.url, second.url]);

    const photo = await callTool(token, 'add_gallery_photo', {
      image: second.url,
      takenAt: '2020-02-10T21:00:00-03:00',
      eventId: id,
    });
    expect(photo.isError).toBe(false);
  });

  it('saves, lists, edits and moves along a social media post', async () => {
    const png = (await pngFile()).toString('base64');
    const first = (await callTool(token, 'upload_file', { base64: png })).json();
    const second = (await callTool(token, 'upload_file', { base64: png })).json();

    const created = await callTool(token, 'create_social_post', {
      channel: 'INSTAGRAM_POST',
      title: `Carrusel ${uid()}`,
      text: 'Primera versión del caption',
      images: [first.id, second.id],
    });
    expect(created.isError).toBe(false);
    const post = created.json();
    expect(post).toMatchObject({
      status: 'DRAFT',
      images: [first.url, second.url],
      createdBy: { id: adminId },
      path: `/admin/redes#${post.id}`,
    });

    const reordered = await callTool(token, 'update_social_post', {
      id: post.id,
      images: [second.url, first.id],
      text: 'Caption final',
    });
    expect(reordered.json()).toMatchObject({
      images: [second.url, first.url],
      text: 'Caption final',
      updated: ['text', 'images'],
    });

    const notLinkedIn = await callTool(token, 'update_social_post', { id: post.id, pdf: first.id });
    expect(notLinkedIn.isError).toBe(true);

    const scheduled = await callTool(token, 'set_social_post_status', {
      id: post.id,
      status: 'SCHEDULED',
      scheduledFor: '2026-12-20T18:00:00-03:00',
    });
    expect(scheduled.json()).toMatchObject({
      status: 'SCHEDULED',
      approvedBy: { id: adminId },
      scheduledFor: '2026-12-20T21:00:00.000Z',
    });

    const listed = await callTool(token, 'list_social_posts', { status: 'SCHEDULED' });
    expect(listed.json().items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: post.id })]),
    );
    const drafts = await callTool(token, 'list_social_posts', { status: 'DRAFT' });
    expect(drafts.json().items.map((item: { id: string }) => item.id)).not.toContain(post.id);

    const published = await callTool(token, 'set_social_post_status', {
      id: post.id,
      status: 'PUBLISHED',
      publishedUrl: 'https://www.instagram.com/p/abc',
    });
    expect(published.json()).toMatchObject({
      status: 'PUBLISHED',
      publishedUrl: 'https://www.instagram.com/p/abc',
    });
  });

  it('audits reads of private data, but not public reads', async () => {
    const fresh = await mcpAdmin();
    const freshToken = await connect(fresh.id);
    await callTool(freshToken, 'search_members', { query: 'nadie' });
    await callTool(freshToken, 'list_events', {});
    const reads = await prisma.appLog.findMany({
      where: { userId: fresh.id, message: { startsWith: '[mcp] read' } },
      select: { message: true },
    });
    expect(reads.map((row) => row.message)).toEqual(['[mcp] read search_members']);
  });

  it('caps the writes that notify the community per connection', async () => {
    const fresh = await mcpAdmin();
    const freshToken = await connect(fresh.id);
    const event = await prisma.event.create({
      data: {
        name: `Evento ${uid()}`,
        description: 'Un evento para probar el límite de avisos',
        date: new Date(Date.now() + 7 * 86400000),
        isOnline: true,
        createdById: fresh.id,
      },
    });
    // Drafts and announcements outside an event reach no one, so they don't spend the cap.
    for (let i = 0; i < 6; i++) {
      const draft = await callTool(freshToken, 'create_announcement', {
        title: `Borrador ${i}`,
        content: 'Un borrador que no avisa a nadie.',
        category: 'evento',
        eventId: event.id,
        published: false,
      });
      expect(draft.isError).toBe(false);
    }
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(
        await callTool(freshToken, 'create_announcement', {
          title: `Aviso ${i}`,
          content: 'Un anuncio publicado que les llega a los inscriptos.',
          category: 'evento',
          eventId: event.id,
        }),
      );
    }
    expect(results.slice(0, 5).every((result) => !result.isError)).toBe(true);
    expect(results[5]).toMatchObject({ isError: true });
    expect(results[5].text).toContain('avisos');
    // Other writes still have their own, wider budget.
    const other = await callTool(freshToken, 'reject_recommendation', { id: 'no-such-item' });
    expect(other.text).toBe('Recomendación no encontrada');
  });

  it('only counts an event edit against the notify cap when it can reach someone signed up', async () => {
    const fresh = await mcpAdmin();
    const freshToken = await connect(fresh.id);
    const inAWeek = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
    const draft = await prisma.event.create({
      data: {
        name: `Borrador ${uid()}`,
        description: 'Un borrador que todavía nadie puede ver',
        date: new Date(inAWeek(7)),
        isOnline: true,
        createdById: fresh.id,
      },
    });
    // A draft has no one signed up: moving it or editing its text notifies nobody.
    for (let i = 0; i < 8; i++) {
      const edit = await callTool(freshToken, 'update_event', {
        id: draft.id,
        ...(i % 2 ? { date: inAWeek(8 + i) } : { description: `Descripción número ${i}` }),
      });
      expect(edit.isError).toBe(false);
    }

    const member = await quickUser({ name: `Inscripto ${uid()}` });
    const published = await prisma.event.create({
      data: {
        name: `Evento ${uid()}`,
        description: 'Un evento publicado con gente inscripta',
        date: new Date(inAWeek(7)),
        isOnline: true,
        publishedAt: new Date(),
        createdById: fresh.id,
        registrations: { create: { userId: member.id } },
      },
    });
    const moves = [];
    for (let i = 0; i < 6; i++)
      moves.push(
        await callTool(freshToken, 'update_event', { id: published.id, date: inAWeek(9 + i) }),
      );
    expect(moves.slice(0, 5).every((result) => !result.isError)).toBe(true);
    expect(moves[5].text).toContain('avisos');
    // Its text still goes through: only date and place changes reach the people signed up.
    const text = await callTool(freshToken, 'update_event', {
      id: published.id,
      description: 'Una descripción nueva, sin avisos',
    });
    expect(text.isError).toBe(false);
  });

  it('rate limits each connection', async () => {
    let status = 200;
    for (let i = 0; i < 301 && status === 200; i++)
      status = (await rpc('tools/list', {}, { token })).status;
    expect(status).toBe(429);
  });
});

describe('usage log', () => {
  it('records every call with its client, ids and argument names, never their values', async () => {
    const admin = await mcpAdmin();
    const token = await connect(admin.id);
    const secretQuery = `consulta-${uid()}`;
    await callTool(token, 'search_members', { query: secretQuery });
    await callTool(token, 'get_event', { id: 'no-such-event' });

    const calls = await prisma.mcpToolCall.findMany({
      where: { userId: admin.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(calls).toEqual([
      expect.objectContaining({
        tool: 'search_members',
        kind: 'read',
        ok: true,
        error: null,
        clientName: 'Claude',
        // Defaults filled in by the input schema count as arguments too.
        args: { fields: expect.arrayContaining(['query']) },
      }),
      expect.objectContaining({
        tool: 'get_event',
        ok: false,
        error: 'Evento no encontrado',
        args: { id: 'no-such-event', fields: [] },
      }),
    ]);
    expect(JSON.stringify(calls)).not.toContain(secretQuery);
    expect(calls.every((call) => call.durationMs >= 0)).toBe(true);
  });

  it('adds up the calls per tool, client and admin, with the latest first in the log', async () => {
    const admin = await mcpAdmin();
    const token = await connect(admin.id);
    const before = await getMcpUsage();
    await callTool(token, 'get_faqs');
    await callTool(token, 'get_faqs');
    await callTool(token, 'get_event', { id: 'no-such-event' });

    const usage = await getMcpUsage();
    expect(usage.total - before.total).toBe(3);
    expect(usage.failed - before.failed).toBe(1);
    const faqs = (data: typeof usage) => data.tools.find((row) => row.tool === 'get_faqs');
    expect((faqs(usage)?.count ?? 0) - (faqs(before)?.count ?? 0)).toBe(2);
    expect(usage.admins.find((row) => row.userId === admin.id)).toMatchObject({
      name: admin.name,
      count: 3,
    });
    const sum = (data: typeof usage) => data.daily.reduce((total, day) => total + day.count, 0);
    expect(sum(usage) - sum(before)).toBe(3);
    expect(usage.log[0]).toMatchObject({ tool: 'get_event', ok: false });

    const failedOnly = await getMcpUsage({ failed: true });
    expect(failedOnly.log.every((entry) => !entry.ok)).toBe(true);
    const oneTool = await getMcpUsage({ tool: 'get_faqs' });
    expect(oneTool.log.length).toBeGreaterThanOrEqual(2);
    expect(oneTool.log.every((entry) => entry.tool === 'get_faqs')).toBe(true);
  });
});
