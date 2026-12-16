// Where else to look for work, besides /empleos, by how you'd be hired. A recommendation, not a
// partnership: none of these pays to be here.

export type JobPlatformKind = 'dependencia' | 'contractor' | 'freelance';

export interface JobPlatform {
  name: string;
  url: string;
  /** What it's good for, in a few words. */
  note: string;
}

export const JOB_PLATFORM_KINDS: { id: JobPlatformKind; label: string; description: string }[] = [
  {
    id: 'dependencia',
    label: 'relación de dependencia',
    description: 'Un puesto fijo, en blanco, con una empresa.',
  },
  {
    id: 'contractor',
    label: 'contractor',
    description: 'Trabajo remoto para empresas de afuera, facturando como independiente.',
  },
  {
    id: 'freelance',
    label: 'freelance',
    description: 'Proyectos puntuales con distintos clientes.',
  },
];

export const jobPlatforms: Record<JobPlatformKind, JobPlatform[]> = {
  dependencia: [
    { name: 'LinkedIn Jobs', url: 'https://www.linkedin.com/jobs/', note: 'la más grande' },
    { name: 'Get on Board', url: 'https://www.getonbrd.com/', note: 'tech en Latinoamérica' },
    { name: 'Wellfound', url: 'https://wellfound.com/jobs', note: 'startups' },
    { name: 'Indeed', url: 'https://ar.indeed.com/', note: 'de todo, también local' },
  ],
  contractor: [
    { name: 'Silver.dev', url: 'https://silver.dev/', note: 'remoto para EE.UU. desde Argentina' },
    { name: 'Arc.dev', url: 'https://arc.dev/', note: 'remoto, con proceso de selección' },
    { name: 'We Work Remotely', url: 'https://weworkremotely.com/', note: 'solo remoto' },
    { name: 'Remotive', url: 'https://remotive.com/', note: 'solo remoto' },
  ],
  freelance: [
    { name: 'Workana', url: 'https://www.workana.com/', note: 'clientes de Latinoamérica' },
    { name: 'Upwork', url: 'https://www.upwork.com/', note: 'la más grande' },
    { name: 'Toptal', url: 'https://www.toptal.com/', note: 'perfiles senior, con filtro' },
    { name: 'Fiverr', url: 'https://www.fiverr.com/', note: 'servicios por paquete' },
  ],
};
