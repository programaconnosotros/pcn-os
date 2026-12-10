import { ArrowUpRight } from 'lucide-react';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import {
  certificationAreas,
  certifications,
  certificationSteps,
  type Certification,
} from '@/data/certifications';
import { cn } from '@/lib/utils';

const Heading = ({ children }: { children: string }) => (
  <h4 className="mb-1.5 font-mono text-[11px] tracking-wider text-pcnGreen-600 uppercase">
    {children}
  </h4>
);

const CertificationRow = ({ certification }: { certification: Certification }) => (
  <details className={cn(ruledCellClassName, 'min-w-0 group hover:open:bg-transparent')}>
    <summary className="flex cursor-pointer list-none items-start gap-2 px-3 py-2.5 font-mono group-open:border-b group-open:border-pcnGreen-200 [&::-webkit-details-marker]:hidden">
      <span
        aria-hidden
        className="w-3 shrink-0 text-sm text-pcnGreen-500 transition-transform group-open:rotate-90"
      >
        ›
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold group-open:text-pcnGreen">
          {certification.name}
        </span>
        <span className="block text-xs text-muted-foreground">
          {certification.issuer} · {certification.level}
        </span>
      </span>
      <span className="shrink-0 pt-0.5 text-right text-[11px] text-muted-foreground">
        {certification.exam.cost.split(' (')[0]}
      </span>
    </summary>

    <div className="space-y-4 px-3 py-4 sm:pl-8">
      <div>
        <Heading>qué valida</Heading>
        <p className="text-sm leading-relaxed text-muted-foreground">{certification.validates}</p>
      </div>

      <div>
        <Heading>el examen</Heading>
        <dl className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[110px_1fr]">
          {(
            [
              ['costo', certification.exam.cost],
              ['formato', certification.exam.format],
              ['cómo se rinde', certification.exam.delivery],
              ['validez', certification.exam.validity],
            ] as const
          ).map(([term, detail]) => (
            <div key={term} className="contents">
              <dt className="font-mono text-pcnGreen">{term}</dt>
              <dd className="leading-relaxed text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div>
        <Heading>cómo prepararse</Heading>
        <ol className="space-y-1.5 text-sm leading-relaxed text-muted-foreground">
          {certification.prepare.map((step, index) => (
            <li key={step.text} className="flex gap-2">
              <span className="shrink-0 font-mono text-xs text-pcnGreen-500 tabular-nums">
                {index + 1}.
              </span>
              <span>
                {step.text}
                {step.url && (
                  <>
                    {' '}
                    <a
                      href={step.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono text-xs text-pcnGreen hover:underline"
                    >
                      {new URL(step.url).hostname.replace(/^www\./, '')}
                      <ArrowUpRight className="size-3" />
                    </a>
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <a
        href={certification.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 font-mono text-xs text-pcnGreen hover:underline"
      >
        página oficial, guía del examen y reserva <ArrowUpRight className="size-3.5" />
      </a>
    </div>
  </details>
);

/** Industry certifications worth getting, and how to prepare and sit them. */
export function Certifications() {
  return (
    <section aria-labelledby="certificaciones" className="mb-14">
      <h2
        id="certificaciones"
        className="mb-2 scroll-mt-20 font-mono text-[11px] tracking-[0.2em] text-pcnGreen-600 uppercase"
      >
        <span className="text-pcnGreen-300">{'// '}</span>
        certificaciones recomendadas
      </h2>
      <p className="mb-4 max-w-3xl text-xs leading-relaxed text-muted-foreground">
        Las más reconocidas de la industria, qué valida cada una y cómo prepararte. Los precios son
        aproximados y cambian seguido: confirmalos en la página oficial antes de reservar.
      </p>

      <details className="mb-6 group overflow-hidden border border-pcnGreen-200">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 font-mono text-sm group-open:border-b group-open:border-pcnGreen-200 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden
            className="w-3 shrink-0 text-pcnGreen-500 transition-transform group-open:rotate-90"
          >
            ›
          </span>
          <span className="font-semibold group-open:text-pcnGreen">
            cómo rendir una certificación
          </span>
          <span className="text-xs text-muted-foreground">· {certificationSteps.length} pasos</span>
        </summary>
        <ol className="-mr-px -mb-px grid sm:grid-cols-2 lg:grid-cols-3">
          {certificationSteps.map((step, index) => (
            <li key={step.title} className="border-r border-b border-pcnGreen-200 px-3 py-3">
              <span className="font-mono text-xs text-pcnGreen">
                {String(index + 1).padStart(2, '0')} {step.title}
              </span>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.detail}</p>
            </li>
          ))}
        </ol>
      </details>

      <div className="space-y-6">
        {certificationAreas.map((area) => {
          const inArea = certifications.filter((certification) => certification.area === area);
          return (
            <div key={area}>
              <h3 className="mb-2 flex items-center gap-2 font-mono text-xs tracking-widest text-pcnGreen-500 uppercase">
                <span className="text-pcnGreen/60">#</span>
                {area}
                <span className="text-muted-foreground/60">({inArea.length})</span>
                <span className="h-px flex-1 bg-pcnGreen-200" />
              </h3>
              <RuledGrid>
                {inArea.map((certification) => (
                  <CertificationRow key={certification.name} certification={certification} />
                ))}
              </RuledGrid>
            </div>
          );
        })}
      </div>
    </section>
  );
}
