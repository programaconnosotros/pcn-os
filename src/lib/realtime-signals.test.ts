import { publish } from '@/lib/realtime';
import { signalWrite } from './realtime-signals';

jest.mock('@/lib/realtime', () => ({ publish: jest.fn() }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('signalWrite', () => {
  it('announces new content to the feed once a burst settles', () => {
    signalWrite('GalleryItem', 'createMany', { count: 30 });
    signalWrite('ForumPost', 'create', { id: 'p1', title: 'Un tema' });
    expect(publish).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('feed', {
      kind: 'foro',
      title: 'Un tema',
      href: '/foro/tema/p1',
    });
  });

  it('builds each kind of announcement', () => {
    const cases: [Parameters<typeof signalWrite>[0], object, object][] = [
      [
        'Event',
        { id: 'e1', name: 'Meetup' },
        { kind: 'evento', title: 'Meetup', href: '/eventos/e1' },
      ],
      ['Talk', { title: 'Testing' }, { kind: 'charla', title: 'Testing', href: '/charlas' }],
      ['Setup', { id: 's1', title: 'Escritorio' }, { kind: 'setup', href: '/setups/s1' }],
      ['Project', { id: 'p1', title: 'App' }, { kind: 'proyecto', href: '/proyectos/p1' }],
      ['Advice', { id: 'a1', content: 'x'.repeat(100) }, { kind: 'consejo', href: '/consejos/a1' }],
    ];
    for (const [model, row, expected] of cases) {
      signalWrite(model, 'create', row);
      jest.advanceTimersByTime(1_500);
      expect(publish).toHaveBeenLastCalledWith('feed', expect.objectContaining(expected));
    }
    expect((jest.mocked(publish).mock.lastCall![1] as { title: string }).title).toHaveLength(80);
  });

  it('announces a recommendation when it is approved, and a fresh badge', () => {
    const now = new Date();
    signalWrite('Recommendation', 'update', {
      kind: 'VIDEO',
      status: 'APPROVED',
      reviewedAt: now,
      title: 'Charla',
      isTalk: true,
    });
    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenLastCalledWith('feed', {
      kind: 'charla',
      title: 'Charla',
      href: '/charlas?tab=externas',
    });

    signalWrite('Recommendation', 'create', {
      kind: 'ARTICLE',
      status: 'APPROVED',
      reviewedAt: now,
      title: 'Artículo',
      isTalk: false,
    });
    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenLastCalledWith('feed', {
      kind: 'lectura',
      title: 'Artículo',
      href: '/lectura',
    });

    signalWrite('UserBadge', 'upsert', { userId: 'u1', awardedAt: now });
    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenLastCalledWith('feed', {
      kind: 'insignia',
      title: 'Nueva insignia en la comunidad',
      href: '/perfil/u1',
    });
  });

  it('announces no pending recommendations, old approvals being edited or badges already held', () => {
    const old = new Date(Date.now() - 86_400_000);
    signalWrite('Recommendation', 'create', {
      kind: 'VIDEO',
      status: 'PENDING',
      reviewedAt: null,
      title: 'Pendiente',
    });
    signalWrite('Recommendation', 'update', {
      kind: 'BOOK',
      status: 'APPROVED',
      reviewedAt: old,
      title: 'Editado',
    });
    signalWrite('Recommendation', 'update', {
      kind: 'BOOK',
      status: 'REJECTED',
      reviewedAt: new Date(),
      title: 'Rechazado',
    });
    signalWrite('UserBadge', 'upsert', { userId: 'u1', awardedAt: old });
    jest.advanceTimersByTime(1_500);
    // Open feeds still refresh, but no toast pops up anywhere.
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('feed', undefined);
  });

  it('tells open feeds that something changed, without a toast, on edits and deletions', () => {
    const cases: [Parameters<typeof signalWrite>[0], string, object][] = [
      ['Advice', 'update', { id: 'a1', content: 'editado' }],
      ['ForumPost', 'delete', { id: 'p1', title: 'Borrado' }],
      ['GalleryItem', 'deleteMany', { count: 3 }],
      ['HiddenFeedItem', 'create', { id: 'h1', itemId: 'charla-t1' }],
      ['Announcement', 'create', { id: 'n1', title: 'Aviso' }],
      ['Setup', 'create', { id: 's1', title: '' }],
      ['Event', 'create', { id: 'e1', name: 'Borrador', deletedAt: new Date() }],
      ['User', 'create', { id: 'u1', name: 'Nueva' }],
    ];
    for (const [model, operation, row] of cases) {
      signalWrite(model, operation, row);
      jest.advanceTimersByTime(1_500);
      expect([model, operation, jest.mocked(publish).mock.lastCall]).toEqual([
        model,
        operation,
        ['feed', undefined],
      ]);
    }
    expect(publish).toHaveBeenCalledTimes(cases.length);
  });

  it('keeps the news of a burst that also changes other rows', () => {
    signalWrite('ForumPost', 'create', { id: 'p1', title: 'Un tema' });
    signalWrite('ForumCategory', 'update', { id: 'c1' });
    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('feed', expect.objectContaining({ title: 'Un tema' }));
  });

  it('ignores models outside the feed and members editing their profile', () => {
    signalWrite('ContentMark', 'upsert', { id: 'm1' });
    signalWrite('Comment', 'create', { id: 'c1' });
    signalWrite('User', 'update', { id: 'u1', name: 'Otro nombre' });
    jest.advanceTimersByTime(1_500);
    expect(publish).not.toHaveBeenCalled();
  });

  it("tells an event's page when its registrations or the event change", () => {
    signalWrite('EventRegistration', 'create', { id: 'r1', eventId: 'e1' });
    signalWrite('EventWaitlistEntry', 'delete', { id: 'w1', eventId: 'e1' });
    signalWrite('Event', 'update', { id: 'e2', name: 'Meetup' });
    signalWrite('EventRegistration', 'updateMany', { count: 3 });
    jest.advanceTimersByTime(1_500);
    expect(publish).toHaveBeenCalledWith('event:e1', undefined);
    expect(publish).toHaveBeenCalledWith('event:e2', undefined);
    // Editing the event also changes its item in the feed.
    expect(publish).toHaveBeenCalledWith('feed', undefined);
    expect(publish).toHaveBeenCalledTimes(3);
  });
});
