import prisma from '@/lib/prisma';
import { listOpenJobOffers } from '@/lib/job-offers';
import { actAs } from '@/test/db/fixtures';
import { quickUser } from '@/test/db/actions-fixtures';
import type { ImportedJobOfferInput, JobOfferInput } from '@/schemas/job-offer-schema';
import {
  closeJobOffer,
  createJobOffer,
  deleteJobOffer,
  importJobOffer,
  setJobOfferAvailable,
  updateJobOffer,
} from './job-offers';

// /empleos against a real Postgres: posting, editing, closing and deleting offers, and which ones
// the board lists.

const offer = (overrides: Partial<JobOfferInput> = {}): JobOfferInput => ({
  title: 'Frontend developer',
  company: 'Acme',
  location: 'Córdoba',
  type: 'full-time',
  modality: 'hibrido',
  seniority: 'semi-senior',
  description: 'Buscamos alguien con ganas de construir producto con React.',
  tags: ['React', 'TypeScript', 'React'],
  applyUrl: 'rrhh@acme.dev',
  ...overrides,
});

const listedIds = async () => (await listOpenJobOffers()).map(({ id }) => id);

it('lets a member post an offer and lists only open ones with an author', async () => {
  const member = await quickUser();
  const legacy = await prisma.jobOffers.create({
    data: {
      title: 'Seed',
      company: 'Fake',
      description: 'Sin autor',
      location: 'x',
      type: 'Full-time',
      available: true,
      tags: [],
    },
  });
  await actAs(member.id);

  const { id } = await createJobOffer(offer());
  expect(await prisma.jobOffers.findUniqueOrThrow({ where: { id } })).toMatchObject({
    authorId: member.id,
    available: true,
    tags: ['React', 'TypeScript'],
    modality: 'hibrido',
  });
  const ids = await listedIds();
  expect(ids).toContain(id);
  expect(ids).not.toContain(legacy.id);

  await expect(createJobOffer(offer({ applyUrl: 'http://inseguro.dev' }))).rejects.toThrow(
    /link https o un email/,
  );
  await actAs();
  await expect(createJobOffer(offer())).rejects.toThrow('Debes estar autenticado');
});

it('lets only the author or an admin edit, close and delete it', async () => {
  const [author, other, admin] = [
    await quickUser(),
    await quickUser(),
    await quickUser({ role: 'ADMIN' }),
  ];
  await actAs(author.id);
  const { id } = await createJobOffer(offer());

  await actAs(other.id);
  await expect(updateJobOffer(id, offer({ title: 'Otro' }))).rejects.toThrow(/Solo quien publicó/);
  await expect(deleteJobOffer(id)).rejects.toThrow(/Solo quien publicó/);

  await actAs(author.id);
  await updateJobOffer(
    id,
    offer({ title: 'Backend developer', applyUrl: 'https://acme.dev/jobs' }),
  );
  expect(await prisma.jobOffers.findUniqueOrThrow({ where: { id } })).toMatchObject({
    title: 'Backend developer',
    applyUrl: 'https://acme.dev/jobs',
  });
  await setJobOfferAvailable(id, false);
  expect(await listedIds()).not.toContain(id);
  await setJobOfferAvailable(id, true);
  expect(await listedIds()).toContain(id);

  await actAs(admin.id);
  await deleteJobOffer(id);
  expect(await prisma.jobOffers.findUnique({ where: { id } })).toBeNull();
});

it('tells every other member about a new offer', async () => {
  const [author, reader] = [await quickUser(), await quickUser()];
  await actAs(author.id);

  const { id } = await createJobOffer(offer({ title: 'Backend developer', company: 'Globex' }));

  const notification = await prisma.notification.findFirstOrThrow({
    where: { userId: reader.id, type: 'job_offer_created' },
  });
  expect(notification).toMatchObject({
    title: 'Nueva oferta de empleo',
    message: 'Backend developer en Globex.',
  });
  expect(JSON.parse(notification.metadata!)).toEqual({
    jobOfferId: id,
    href: '/empleos?q=Backend%20developer',
  });
  expect(
    await prisma.notification.count({ where: { userId: author.id, type: 'job_offer_created' } }),
  ).toBe(0);
});

const imported = (overrides: Partial<ImportedJobOfferInput> = {}): ImportedJobOfferInput => ({
  title: 'Senior backend engineer',
  company: 'Ramp',
  sourceName: 'Ramp',
  url: `https://jobs.example.com/ramp/${Math.random().toString(36).slice(2)}`,
  modality: 'remote',
  location: 'Remoto (Américas)',
  latamFriendly: 'yes',
  seniority: 'senior',
  salaryMin: 120000,
  salaryMax: 150000,
  currency: 'usd',
  tags: ['backend', 'TypeScript'],
  summary: 'Equipo de pagos: APIs en TypeScript y Postgres, guardias compartidas.',
  ...overrides,
});

it('imports an offer once per original link, marked as imported and without notifying', async () => {
  const [admin, member] = [await quickUser({ role: 'ADMIN' }), await quickUser()];
  await actAs(admin.id);
  const input = imported();

  const first = await importJobOffer(input);
  expect(first.created).toBe(true);
  expect(await prisma.jobOffers.findUniqueOrThrow({ where: { id: first.offer.id } })).toMatchObject(
    {
      imported: true,
      sourceName: 'Ramp',
      sourceUrl: input.url,
      applyUrl: input.url,
      modality: 'remoto',
      type: 'full-time',
      latamFriendly: 'yes',
      currency: 'USD',
      description: input.summary,
      authorId: admin.id,
      available: true,
      closedAt: null,
    },
  );
  expect(await listedIds()).toContain(first.offer.id);
  expect(
    await prisma.notification.count({
      where: { type: 'job_offer_created', metadata: { contains: first.offer.id } },
    }),
  ).toBe(0);

  // The same posting again, even with another title or a #fragment, returns the same offer.
  const again = await importJobOffer({ ...input, title: 'Otro título', url: `${input.url}#apply` });
  expect(again).toEqual({ offer: first.offer, created: false });
  expect(await prisma.jobOffers.count({ where: { sourceUrl: input.url } })).toBe(1);
  expect(await prisma.jobOffers.findUniqueOrThrow({ where: { id: first.offer.id } })).toMatchObject(
    {
      title: 'Senior backend engineer',
    },
  );

  await expect(importJobOffer(imported({ summary: 'x'.repeat(501) }))).rejects.toThrow(
    /500 caracteres/,
  );
  await expect(importJobOffer(imported({ url: 'http://inseguro.dev/job' }))).rejects.toThrow(
    /https/,
  );
  await expect(importJobOffer(imported({ salaryMin: 200000 }))).rejects.toThrow(/salaryMin/);

  await actAs(member.id);
  await expect(importJobOffer(imported())).rejects.toThrow(/Solo un admin/);
});

it('closes an offer by id or by its original link, keeping it and its closing date', async () => {
  const [admin, member] = [await quickUser({ role: 'ADMIN' }), await quickUser()];
  await actAs(admin.id);
  const byUrl = (await importJobOffer(imported())).offer;
  const byId = (await importJobOffer(imported())).offer;

  await actAs(member.id);
  await expect(closeJobOffer({ id: byId.id })).rejects.toThrow(/Solo un admin/);

  await actAs(admin.id);
  const closed = await closeJobOffer({ url: `${byUrl.sourceUrl}#top` });
  expect(closed).toMatchObject({ alreadyClosed: false, offer: { id: byUrl.id, available: false } });
  expect(closed.offer.closedAt).toBeInstanceOf(Date);
  const { closedAt } = closed.offer;

  const twice = await closeJobOffer({ id: byUrl.id });
  expect(twice).toMatchObject({ alreadyClosed: true, offer: { closedAt } });

  await closeJobOffer({ id: byId.id });
  const ids = await listedIds();
  expect(ids).not.toContain(byUrl.id);
  expect(ids).not.toContain(byId.id);
  expect(await prisma.jobOffers.count({ where: { id: { in: [byUrl.id, byId.id] } } })).toBe(2);

  await expect(closeJobOffer({ url: 'https://jobs.example.com/no-existe' })).rejects.toThrow(
    'La oferta no existe',
  );
  await expect(closeJobOffer({})).rejects.toThrow(/id o la url/);
});

it('records when a member closes their offer, and clears it when they open it again', async () => {
  const member = await quickUser();
  await actAs(member.id);
  const { id } = await createJobOffer(offer());

  await setJobOfferAvailable(id, false);
  expect((await prisma.jobOffers.findUniqueOrThrow({ where: { id } })).closedAt).toBeInstanceOf(
    Date,
  );
  await setJobOfferAvailable(id, true);
  expect((await prisma.jobOffers.findUniqueOrThrow({ where: { id } })).closedAt).toBeNull();
});
