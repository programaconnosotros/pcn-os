import { prismaMock } from '@/test/prisma';
import { mockCookies } from '@/test/cookies';
import { sendEmails } from '@/lib/email';
import { announceEvent, setEventDraft } from './event-publishing';

jest.mock('@/lib/email', () => ({ sendEmails: jest.fn(async () => 0) }));
// react-email's render needs ESM dynamic imports, which Jest doesn't run: plain static markup.
jest.mock('@react-email/render', () => ({
  render: async (element: React.ReactElement) =>
    require('react-dom/server').renderToStaticMarkup(element),
}));

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-admin',
  name: 'Admin',
  email: 'admin@pcn.com',
  role: 'ADMIN',
  isAmbassador: false,
  ...overrides,
});

const signIn = (sessionUser = user()) => {
  mockCookies({ sessionId: 's1' });
  prismaMock.session.findUnique.mockResolvedValue({
    id: 's1',
    userId: sessionUser.id,
    expires: new Date('2099-01-01'),
    user: sessionUser,
  } as any);
};

const future = () => new Date(Date.now() + 7 * 86_400_000);

const event = (overrides: Record<string, unknown> = {}) => ({
  id: 'event-5',
  name: 'Meetup',
  date: future(),
  isOnline: false,
  placeName: 'GCBA HQ',
  address: 'Diagonal Norte 1234',
  city: 'Buenos Aires',
  publishedAt: new Date('2026-01-01'),
  announcedAt: null,
  createdById: 'user-admin',
  deletedAt: null,
  organizers: [],
  ...overrides,
});

describe('setEventDraft', () => {
  it('rejects anyone who cannot edit the event', async () => {
    signIn(user({ id: 'u2', role: 'REGULAR' }));
    prismaMock.event.findUnique.mockResolvedValue(event() as any);

    await expect(setEventDraft('event-5', true)).rejects.toThrow('No tienes permisos');
    expect(prismaMock.event.update).not.toHaveBeenCalled();
  });

  it('takes an event back to draft', async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event() as any);

    const result = await setEventDraft('event-5', true);

    expect(prismaMock.event.update).toHaveBeenCalledWith({
      where: { id: 'event-5' },
      data: { publishedAt: null },
    });
    expect(result).toMatchObject({ draft: true, publishedAt: null, canAnnounce: false });
  });

  it('publishes a draft without notifying anyone, and says it can be announced', async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event({ publishedAt: null }) as any);

    const result = await setEventDraft('event-5', false);

    const { data } = prismaMock.event.update.mock.calls[0][0] as any;
    expect(data.publishedAt).toBeInstanceOf(Date);
    expect(result).toMatchObject({ draft: false, canAnnounce: true });
    expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
    expect(sendEmails).not.toHaveBeenCalled();
  });

  it("doesn't offer to announce an event already announced or already over", async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(
      event({ publishedAt: null, announcedAt: new Date() }) as any,
    );
    expect((await setEventDraft('event-5', false)).canAnnounce).toBe(false);

    prismaMock.event.findUnique.mockResolvedValue(
      event({ publishedAt: null, date: new Date('2020-01-01') }) as any,
    );
    expect((await setEventDraft('event-5', false)).canAnnounce).toBe(false);
  });
});

describe('announceEvent', () => {
  it('notifies and emails every other member once', async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event() as any);
    prismaMock.event.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.user.findMany
      .mockResolvedValueOnce([{ id: 'user-admin' }, { id: 'u2' }] as any)
      .mockResolvedValueOnce([
        { name: 'Ana López', email: 'ana@example.com' },
        { name: 'Beto <b>', email: 'beto@example.com' },
      ] as any);

    await announceEvent('event-5');

    expect(prismaMock.event.updateMany).toHaveBeenCalledWith({
      where: { id: 'event-5', announcedAt: null, publishedAt: { not: null }, deletedAt: null },
      data: { announcedAt: expect.any(Date) },
    });
    expect(prismaMock.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          type: 'event_created',
          userId: 'u2',
          message: expect.stringContaining('"Meetup"'),
          metadata: JSON.stringify({ eventId: 'event-5', href: '/eventos/event-5' }),
        }),
      ],
    });
    expect(prismaMock.user.findMany).toHaveBeenLastCalledWith({
      where: {
        suspendedAt: null,
        deactivatedAt: null,
        emailVerified: true,
        id: { not: 'user-admin' },
      },
      select: { name: true, email: true },
    });
    const messages = jest.mocked(sendEmails).mock.calls[0][0];
    expect(messages.map((message) => message.to)).toEqual(['ana@example.com', 'beto@example.com']);
    expect(messages[0].subject).toBe('Nuevo evento: Meetup');
    expect(messages[0].html).toContain('GCBA HQ, Diagonal Norte 1234, Buenos Aires');
    expect(messages[1].html).not.toContain('<b>');
  });

  it('still notifies in the app when the emails cannot go out', async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event() as any);
    prismaMock.event.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.user.findMany.mockResolvedValue([
      { id: 'u2', name: 'Ana', email: 'ana@example.com' },
    ] as any);
    jest.mocked(sendEmails).mockRejectedValueOnce(new Error('Resend: daily_quota_exceeded'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(announceEvent('event-5')).resolves.toMatchObject({ id: 'event-5' });
    expect(prismaMock.notification.createMany).toHaveBeenCalled();
  });

  it.each([
    ['a draft', { publishedAt: null }, 'Publicá el evento'],
    ['an event already announced', { announcedAt: new Date() }, 'ya se anunció'],
    ['an event that already happened', { date: new Date('2020-01-01') }, 'ya pasó'],
  ])('refuses %s', async (_label, overrides, message) => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event(overrides) as any);

    await expect(announceEvent('event-5')).rejects.toThrow(message);
    expect(prismaMock.event.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
  });

  it('sends nothing when another request announced it first', async () => {
    signIn();
    prismaMock.event.findUnique.mockResolvedValue(event() as any);
    prismaMock.event.updateMany.mockResolvedValue({ count: 0 });

    await expect(announceEvent('event-5')).rejects.toThrow('ya se anunció');
    expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
    expect(sendEmails).not.toHaveBeenCalled();
  });

  it('rejects anyone who cannot edit the event', async () => {
    signIn(user({ id: 'u2', role: 'REGULAR' }));
    prismaMock.event.findUnique.mockResolvedValue(event() as any);

    await expect(announceEvent('event-5')).rejects.toThrow('No tienes permisos');
    expect(prismaMock.event.updateMany).not.toHaveBeenCalled();
  });
});
