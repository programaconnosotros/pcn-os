// Industry certifications the community recommends, with how to prepare and sit each exam.
// Shown on /cursos. Prices and formats change: keep them approximate and link the official page.

export type CertificationArea =
  'cloud' | 'kubernetes y devops' | 'seguridad' | 'desarrollo' | 'agilidad';

export interface Certification {
  name: string;
  /** Who issues it. */
  issuer: string;
  area: CertificationArea;
  level: 'inicial' | 'intermedio' | 'avanzado';
  /** What passing it shows, short and factual. */
  validates: string;
  exam: {
    /** Approximate price of one attempt. */
    cost: string;
    /** Length and kind of questions. */
    format: string;
    /** Where and how you sit it. */
    delivery: string;
    /** How long it stays valid. */
    validity: string;
  };
  /** How to get ready, in order. */
  prepare: { text: string; url?: string }[];
  /** Official page: exam guide, price and booking. */
  url: string;
}

export const certificationAreas: CertificationArea[] = [
  'cloud',
  'kubernetes y devops',
  'seguridad',
  'desarrollo',
  'agilidad',
];

export const certifications: Certification[] = [
  {
    name: 'AWS Certified Cloud Practitioner',
    issuer: 'Amazon Web Services',
    area: 'cloud',
    level: 'inicial',
    validates:
      'Que entendés los conceptos de la nube y los servicios principales de AWS, su seguridad, precios y soporte. No hace falta experiencia técnica previa: es la puerta de entrada a las demás de AWS.',
    exam: {
      cost: 'USD 100',
      format: '90 minutos · 65 preguntas de opción múltiple',
      delivery: 'online con supervisor (Pearson VUE) o en un centro de examen',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Hacé el curso gratuito AWS Cloud Practitioner Essentials en AWS Skill Builder.',
        url: 'https://skillbuilder.aws/',
      },
      { text: 'Leé la guía del examen para saber qué temas entran y con qué peso.' },
      { text: 'Rendí el examen de práctica oficial y repasá cada pregunta que falles.' },
    ],
    url: 'https://aws.amazon.com/certification/certified-cloud-practitioner/',
  },
  {
    name: 'AWS Certified Solutions Architect – Associate',
    issuer: 'Amazon Web Services',
    area: 'cloud',
    level: 'intermedio',
    validates:
      'Que sabés diseñar sistemas en AWS seguros, resilientes, eficientes y a buen costo. Es de las certificaciones cloud más pedidas en búsquedas de backend, DevOps y arquitectura.',
    exam: {
      cost: 'USD 150',
      format: '130 minutos · 65 preguntas de opción múltiple sobre escenarios',
      delivery: 'online con supervisor (Pearson VUE) o en un centro de examen',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Seguí el plan de estudio del examen en AWS Skill Builder.',
        url: 'https://skillbuilder.aws/',
      },
      {
        text: 'Armá cosas de verdad en la capa gratuita: una VPC, un balanceador con EC2 en dos zonas, S3, RDS y Lambda.',
      },
      {
        text: 'Practicá con exámenes simulados hasta superar el 80% con holgura: el examen es de escenarios largos y gana quien lee rápido.',
      },
    ],
    url: 'https://aws.amazon.com/certification/certified-solutions-architect-associate/',
  },
  {
    name: 'AWS Certified AI Practitioner',
    issuer: 'Amazon Web Services',
    area: 'cloud',
    level: 'inicial',
    validates:
      'Que entendés los conceptos de inteligencia artificial, machine learning e IA generativa, y cómo usarlos de forma responsable con los servicios de AWS.',
    exam: {
      cost: 'USD 100',
      format: '90 minutos · 65 preguntas de opción múltiple',
      delivery: 'online con supervisor (Pearson VUE) o en un centro de examen',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Hacé el plan de estudio gratuito del examen en AWS Skill Builder.',
        url: 'https://skillbuilder.aws/',
      },
      { text: 'Probá Amazon Bedrock con un caso propio: prompts, RAG y evaluación de respuestas.' },
    ],
    url: 'https://aws.amazon.com/certification/certified-ai-practitioner/',
  },
  {
    name: 'Microsoft Azure Fundamentals (AZ-900)',
    issuer: 'Microsoft',
    area: 'cloud',
    level: 'inicial',
    validates:
      'Los conceptos de la nube y los servicios básicos de Azure: cómputo, redes, almacenamiento, identidad, costos y gobierno.',
    exam: {
      cost: 'USD 99 (en Latinoamérica suele costar menos)',
      format: '45 minutos · entre 40 y 60 preguntas',
      delivery: 'online con supervisor (Pearson VUE) o en un centro de examen',
      validity: 'no vence',
    },
    prepare: [
      {
        text: 'Hacé la ruta de aprendizaje gratuita de Microsoft Learn, con sandbox de Azure incluido.',
        url: 'https://learn.microsoft.com/credentials/certifications/azure-fundamentals/',
      },
      {
        text: 'Rendí la evaluación de práctica gratuita de Microsoft Learn y anotate a los Virtual Training Days: a veces regalan el voucher del examen.',
      },
    ],
    url: 'https://learn.microsoft.com/credentials/certifications/azure-fundamentals/',
  },
  {
    name: 'Google Cloud Associate Cloud Engineer',
    issuer: 'Google Cloud',
    area: 'cloud',
    level: 'intermedio',
    validates:
      'Que sabés desplegar aplicaciones, operar proyectos y administrar recursos en Google Cloud, desde la consola y desde la línea de comandos.',
    exam: {
      cost: 'USD 125',
      format: '2 horas · entre 50 y 60 preguntas de opción múltiple',
      delivery: 'online con supervisor o en un centro de examen',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Seguí la ruta del examen en Google Cloud Skills Boost, con labs en proyectos temporales.',
        url: 'https://www.cloudskillsboost.google/',
      },
      {
        text: 'Usá gcloud todos los días mientras estudiás: el examen pregunta comandos concretos.',
      },
    ],
    url: 'https://cloud.google.com/learn/certification/cloud-engineer',
  },
  {
    name: 'Certified Kubernetes Administrator (CKA)',
    issuer: 'CNCF y Linux Foundation',
    area: 'kubernetes y devops',
    level: 'intermedio',
    validates:
      'Que sabés instalar, configurar, depurar y mantener clusters de Kubernetes. No hay preguntas de opción múltiple: resolvés tareas reales en una terminal.',
    exam: {
      cost: 'USD 445 aprox. (incluye un segundo intento y dos simulacros)',
      format: '2 horas · tareas prácticas en clusters reales',
      delivery: 'online con supervisor (PSI), desde tu computadora',
      validity: '2 años',
    },
    prepare: [
      {
        text: 'Practicá en un cluster propio (kind o minikube) hasta resolver todo con kubectl sin pensar.',
      },
      {
        text: 'Aprendé a buscar rápido en la documentación oficial: es lo único que podés abrir en el examen.',
        url: 'https://kubernetes.io/docs/',
      },
      {
        text: 'Hacé los dos simulacros de killer.sh que vienen con la compra: son más difíciles que el examen.',
        url: 'https://killer.sh/',
      },
      {
        text: 'Comprala en Black Friday o Cyber Monday: la Linux Foundation hace descuentos grandes.',
      },
    ],
    url: 'https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/',
  },
  {
    name: 'Certified Kubernetes Application Developer (CKAD)',
    issuer: 'CNCF y Linux Foundation',
    area: 'kubernetes y devops',
    level: 'intermedio',
    validates:
      'Que sabés diseñar, desplegar y depurar aplicaciones en Kubernetes: pods, deployments, servicios, configuración, probes y jobs. Pensada para quien desarrolla, no para quien administra el cluster.',
    exam: {
      cost: 'USD 445 aprox. (incluye un segundo intento y dos simulacros)',
      format: '2 horas · tareas prácticas en clusters reales',
      delivery: 'online con supervisor (PSI), desde tu computadora',
      validity: '2 años',
    },
    prepare: [
      {
        text: 'Escribí los manifiestos a mano y también generalos con kubectl create --dry-run=client -o yaml: ahorra muchísimo tiempo.',
      },
      {
        text: 'Hacé los simulacros de killer.sh incluidos y repetilos hasta terminarlos con tiempo de sobra.',
        url: 'https://killer.sh/',
      },
    ],
    url: 'https://training.linuxfoundation.org/certification/certified-kubernetes-application-developer-ckad/',
  },
  {
    name: 'HashiCorp Certified: Terraform Associate',
    issuer: 'HashiCorp',
    area: 'kubernetes y devops',
    level: 'inicial',
    validates:
      'Que entendés infraestructura como código y sabés usar Terraform: providers, estado, módulos, workspaces y el flujo plan y apply.',
    exam: {
      cost: 'USD 70 aprox.',
      format: '1 hora · preguntas de opción múltiple',
      delivery: 'online con supervisor, desde tu computadora',
      validity: '2 años',
    },
    prepare: [
      {
        text: 'Seguí los tutoriales oficiales de preparación del examen.',
        url: 'https://developer.hashicorp.com/terraform/tutorials/certification-associate-tutorials',
      },
      {
        text: 'Levantá y destruí infraestructura real con Terraform, guardando el estado en remoto.',
      },
    ],
    url: 'https://developer.hashicorp.com/certifications/infrastructure-automation',
  },
  {
    name: 'CompTIA Security+',
    issuer: 'CompTIA',
    area: 'seguridad',
    level: 'inicial',
    validates:
      'La base de la ciberseguridad: amenazas y ataques, arquitectura segura, operaciones, gestión de riesgos y cumplimiento. Es la certificación de entrada más pedida en seguridad.',
    exam: {
      cost: 'USD 425 aprox.',
      format: '90 minutos · hasta 90 preguntas, de opción múltiple y prácticas',
      delivery: 'online con supervisor (Pearson VUE) o en un centro de examen',
      validity: '3 años, renovable con formación continua',
    },
    prepare: [
      {
        text: 'Mirá el curso gratuito de Professor Messer, que sigue el temario del examen punto por punto.',
        url: 'https://www.professormesser.com/',
      },
      {
        text: 'Practicá con exámenes simulados y con las preguntas prácticas (performance-based), que son las que más tiempo llevan.',
      },
    ],
    url: 'https://www.comptia.org/certifications/security',
  },
  {
    name: 'OSCP+ (OffSec Certified Professional)',
    issuer: 'OffSec',
    area: 'seguridad',
    level: 'avanzado',
    validates:
      'Que sabés hacer un pentest de punta a punta: encontrar vulnerabilidades, explotarlas, escalar privilegios y comprometer un Active Directory, y documentarlo en un informe profesional.',
    exam: {
      cost: 'desde USD 1.700 aprox. (curso PEN-200, labs y un intento)',
      format: 'casi 24 horas de examen práctico, y 24 horas más para entregar el informe',
      delivery: 'online con supervisor, desde tu computadora',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Empezá por máquinas guiadas en TryHackMe y después pasá a Hack The Box.',
        url: 'https://tryhackme.com/',
      },
      {
        text: 'Hacé el curso PEN-200 y todas las máquinas de sus labs, tomando notas de cada una.',
      },
      {
        text: 'Practicá Active Directory a fondo: el examen siempre incluye un dominio para comprometer.',
      },
    ],
    url: 'https://www.offsec.com/courses/pen-200/',
  },
  {
    name: 'Oracle Certified Professional: Java SE 21 Developer',
    issuer: 'Oracle',
    area: 'desarrollo',
    level: 'intermedio',
    validates:
      'Un dominio profundo de Java moderno: records, sealed classes, pattern matching, streams, concurrencia con virtual threads, módulos y la API estándar.',
    exam: {
      cost: 'USD 245',
      format: '2 horas · 50 preguntas de opción múltiple',
      delivery: 'online con supervisor',
      validity: 'no vence',
    },
    prepare: [
      {
        text: 'Estudiá con la guía oficial de Jeanne Boyarsky y Scott Selikoff para Java SE 21.',
      },
      {
        text: 'Escribí y compilá cada ejemplo: el examen está lleno de código que parece correcto y no compila.',
      },
    ],
    url: 'https://education.oracle.com/oracle-certified-professional-java-se-21-developer/trackp_OCPJSE21',
  },
  {
    name: 'GitHub Foundations',
    issuer: 'GitHub',
    area: 'desarrollo',
    level: 'inicial',
    validates:
      'Que sabés trabajar con Git y GitHub: repositorios, ramas, pull requests, issues, proyectos y la colaboración en código abierto.',
    exam: {
      cost: 'USD 99 (gratis para estudiantes con GitHub Education)',
      format: '2 horas · 75 preguntas de opción múltiple',
      delivery: 'online con supervisor (Pearson VUE)',
      validity: '3 años',
    },
    prepare: [
      {
        text: 'Hacé la ruta gratuita de Microsoft Learn para GitHub Foundations.',
        url: 'https://learn.microsoft.com/training/paths/github-foundations/',
      },
      {
        text: 'Contribuí a un proyecto real, como el código de este sitio: es la mejor práctica para el examen.',
      },
    ],
    url: 'https://resources.github.com/learn/certifications/',
  },
  {
    name: 'Professional Scrum Master I (PSM I)',
    issuer: 'Scrum.org',
    area: 'agilidad',
    level: 'inicial',
    validates:
      'Que entendés Scrum a fondo: roles, eventos, artefactos y por qué existe cada uno. Útil para cualquiera que trabaje en un equipo ágil, no solo para quien hace de Scrum Master.',
    exam: {
      cost: 'USD 200',
      format: '60 minutos · 80 preguntas · se aprueba con 85%',
      delivery: 'online, sin supervisor y cuando quieras',
      validity: 'no vence',
    },
    prepare: [
      {
        text: 'Leé la Guía de Scrum varias veces: son menos de 15 páginas y el examen sale de ahí.',
        url: 'https://scrumguides.org/',
      },
      {
        text: 'Hacé el Scrum Open gratuito hasta sacar 100% varias veces seguidas.',
        url: 'https://www.scrum.org/open-assessments/scrum-open',
      },
    ],
    url: 'https://www.scrum.org/assessments/professional-scrum-master-i-certification',
  },
];

/** What every exam has in common: from choosing one to the day you sit it. */
export const certificationSteps: { title: string; detail: string }[] = [
  {
    title: 'elegí una',
    detail:
      'Mirá qué piden las búsquedas que te interesan y empezá por una de nivel inicial. Una certificación suma, pero no reemplaza proyectos ni experiencia: es mejor una bien preparada que cinco a las apuradas.',
  },
  {
    title: 'leé la guía del examen',
    detail:
      'Cada certificación publica su guía oficial con los temas y el peso de cada uno. Es tu checklist: estudiá con ella al lado y no te vayas por las ramas.',
  },
  {
    title: 'estudiá practicando',
    detail:
      'Videos y libros sirven, pero lo que más prepara es hacer: labs, una cuenta gratuita en la nube, un cluster local. Tomá notas propias de lo que te cueste.',
  },
  {
    title: 'hacé simulacros',
    detail:
      'Rendí exámenes de práctica con tiempo, como si fuera el real. Cuando los aprobás con margen varias veces, estás listo. Repasá por qué cada respuesta es correcta, no solo cuál.',
  },
  {
    title: 'reservá la fecha',
    detail:
      'Se compra y se agenda en la web de la certificación, que suele derivar a Pearson VUE o PSI. Fijar la fecha con unas semanas de margen ayuda a no estirarlo para siempre. Buscá descuentos: Black Friday, vouchers de eventos y precios regionales.',
  },
  {
    title: 'el día del examen',
    detail:
      'Si lo rendís online: probá antes la computadora con el test del sistema, tené el pasaporte o el documento a mano, el escritorio vacío y una habitación sin nadie. Conectate 30 minutos antes. Si no sabés una pregunta, marcala y seguí.',
  },
  {
    title: 'después',
    detail:
      'Sumá el badge a LinkedIn y a tu CV, anotá cuándo vence y contalo en la comunidad: seguro ayuda a alguien que está por rendir la misma.',
  },
];
