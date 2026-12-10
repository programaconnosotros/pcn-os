// Courses partners offer that the interview guides recommend, keyed by the guide they fit.

export interface RecommendedCourse {
  name: string;
  provider: string;
  /** Short, factual: what the course is about. */
  description: string;
  /** Where to enroll. */
  url: string;
}

const ENDPOINT = 'Endpoint Consulting';

export const endpointCourses: RecommendedCourse[] = [
  {
    name: 'Curso de Seguridad Ofensiva',
    provider: ENDPOINT,
    description: 'Pentesting y seguridad ofensiva, con un enfoque práctico.',
    url: 'https://forms.gle/NL3rD2JVhFrJX1B18',
  },
  {
    name: 'Curso de Blue Team',
    provider: ENDPOINT,
    description: 'Seguridad defensiva: monitoreo, detección y respuesta ante ataques.',
    url: 'https://forms.gle/Rgg9dak6ywNNUTS16',
  },
];

/** Endpoint's training catalog, for everything beyond the courses above. */
export const ENDPOINT_TRAININGS_URL = 'https://endpointsecurity.com.ar/capacitaciones';

/** Learning platforms the community recommends beyond single courses, shown on /cursos. */
export interface LearningPlatform {
  name: string;
  /** Square logo under /public. */
  logo: string;
  /** What you get, short and factual. */
  description: string;
  highlights: string[];
  url: string;
  /** How you pay for it. */
  pricing: string;
  /** YYYY-MM-DD, the day it was listed: /feed announces it that day. */
  addedOn: string;
}

export const learningPlatforms: LearningPlatform[] = [
  {
    name: "O'Reilly Learning",
    logo: '/learning-platform-logos/oreilly.webp',
    description:
      "La biblioteca técnica más completa: casi todos los libros de O'Reilly y de unas 200 editoriales más (con títulos en early release), miles de horas de video, cursos en vivo con expertos y laboratorios para practicar.",
    highlights: ['libros y early releases', 'cursos en vivo', 'labs interactivos', 'videos'],
    url: 'https://www.oreilly.com/online-learning/',
    pricing: 'suscripción · prueba gratis',
    addedOn: '2026-10-07',
  },
  {
    name: 'Platzi',
    logo: '/learning-platform-logos/platzi.webp',
    description:
      'Cursos en español organizados en rutas de aprendizaje: programación, desarrollo web y mobile, datos, inteligencia artificial, cloud, diseño e inglés, con certificados al terminar cada curso.',
    highlights: ['en español', 'rutas de aprendizaje', 'certificados', 'inglés técnico'],
    url: 'https://platzi.com/',
    pricing: 'suscripción · algunos cursos gratis',
    addedOn: '2026-12-10',
  },
  {
    name: 'Codely',
    logo: '/learning-platform-logos/codely.webp',
    description:
      'Cursos en español para escribir mejor software: arquitectura hexagonal, DDD, CQRS, testing, refactoring y buenas prácticas, con ejemplos en varios lenguajes y mucho código real.',
    highlights: ['arquitectura', 'DDD', 'testing', 'clean code'],
    url: 'https://codely.com/',
    pricing: 'suscripción · contenido gratis en YouTube',
    addedOn: '2026-12-10',
  },
  {
    name: 'EDteam',
    logo: '/learning-platform-logos/edteam.webp',
    description:
      'Cursos y carreras en español de programación, desarrollo web, bases de datos, DevOps y diseño, dictados por profesionales de Latinoamérica, con proyectos prácticos y certificados.',
    highlights: ['en español', 'carreras completas', 'proyectos', 'certificados'],
    url: 'https://ed.team/',
    pricing: 'suscripción · algunos cursos gratis',
    addedOn: '2026-12-10',
  },
  {
    name: 'AlgoExpert',
    logo: '/learning-platform-logos/algoexpert.webp',
    description:
      'Para preparar la entrevista técnica de algoritmos: cientos de problemas de entrevista con su explicación en video, un editor para resolverlos en varios lenguajes y tests para validar tu solución.',
    highlights: ['entrevistas técnicas', 'algoritmos', 'estructuras de datos', 'videos'],
    url: 'https://www.algoexpert.io/',
    pricing: 'pago anual',
    addedOn: '2026-12-10',
  },
  {
    name: 'SystemsExpert',
    logo: '/learning-platform-logos/systemsexpert.webp',
    description:
      'Del mismo equipo que AlgoExpert, para la entrevista de diseño de sistemas: los fundamentos (escalado, caching, bases de datos, colas) y preguntas de diseño resueltas paso a paso en video.',
    highlights: ['system design', 'entrevistas técnicas', 'escalabilidad', 'videos'],
    url: 'https://www.systemsexpert.io/',
    pricing: 'pago anual',
    addedOn: '2026-12-10',
  },
];
