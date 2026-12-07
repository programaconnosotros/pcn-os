import { prismaMock } from '@/test/prisma';
import { isExistingPage } from './page-visit-targets';

describe('isExistingPage', () => {
  it('accepts fixed pages without touching the database', async () => {
    await expect(isExistingPage('/eventos')).resolves.toBe(true);
    expect(prismaMock.event.findUnique).not.toHaveBeenCalled();
  });

  it('rejects paths that are not a page of the site', async () => {
    await expect(isExistingPage('/eventos/abc/inventado')).resolves.toBe(false);
  });

  it('accepts a profile only when the user exists', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'cuser1' } as any);
    await expect(isExistingPage('/perfil/cuser1')).resolves.toBe(true);

    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await expect(isExistingPage('/perfil/estafa-reclama-tu-premio')).resolves.toBe(false);
  });

  it('accepts a guide that exists in the code and rejects a made-up one', async () => {
    await expect(isExistingPage('/entrevistas/guias/estafa')).resolves.toBe(false);
  });

  describe('/wrapped/[year]', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-03T15:00:00Z'));
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('accepts a year the wrapped can show, without touching the database', async () => {
      await expect(isExistingPage('/wrapped')).resolves.toBe(true);
      await expect(isExistingPage('/wrapped/2026')).resolves.toBe(true);
      expect(prismaMock.event.findUnique).not.toHaveBeenCalled();
    });

    it('rejects a year that cannot be shown', async () => {
      await expect(isExistingPage('/wrapped/2025')).resolves.toBe(false);
      await expect(isExistingPage('/wrapped/2099')).resolves.toBe(false);
      await expect(isExistingPage('/wrapped/abc')).resolves.toBe(false);
    });
  });

  it('rejects segments that are not valid URL encoding', async () => {
    await expect(isExistingPage('/perfil/%E0%A4%A')).resolves.toBe(false);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });
});
