import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Brain } from 'lucide-react';
import { RuledGrid, ruledCellClassName } from '@/components/ui/ruled-grid';
import { JOB_PLATFORM_KINDS, jobPlatforms } from '@/data/job-platforms';
import { cn } from '@/lib/utils';

export interface InterviewPractice {
  /** Interview tracks on /entrevistas (frontend, backend, QA…). */
  tracks: number;
  /** Questions across all of them. */
  questions: number;
}

/** Before applying: practice the interview on /entrevistas. */
export function InterviewBanner({ practice }: { practice: InterviewPractice }) {
  return (
    <Link
      href="/entrevistas"
      className="relative mb-4 flex group items-center gap-3 overflow-hidden border border-pcnGreen-400 bg-pcnGreen/[0.05] px-4 py-3 transition-colors hover:bg-pcnGreen/[0.09] hover:box-glow"
    >
      <span className="flex size-9 shrink-0 items-center justify-center border border-pcnGreen-400 bg-black text-pcnGreen">
        <Brain className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-mono text-sm font-semibold text-pcnGreen">
          ¿Te llamaron para una entrevista? Practicala antes.
        </span>
        <span className="text-xs leading-relaxed text-muted-foreground">
          En /entrevistas simulás entrevistas técnicas y de liderazgo de {practice.tracks} tipos,
          para junior, semi-senior y senior: {practice.questions.toLocaleString('es-AR')} preguntas
          para responder de memoria (active recall), marcar si la sabías y repasar las que no.
        </span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-4 shrink-0 text-pcnGreen transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/** Where else to look, by how you'd be hired. */
export function JobPlatforms({ className }: { className?: string }) {
  return (
    <section aria-labelledby="job-platforms" className={className}>
      <h2
        id="job-platforms"
        className="mb-2 flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase"
      >
        <span className="text-pcnGreen">{'>'}</span>
        <span className="text-foreground">dónde más buscar</span>
        <span aria-hidden className="h-px flex-1 bg-linear-to-r from-pcnGreen-400 to-transparent" />
      </h2>
      <RuledGrid className="grid-cols-1 md:grid-cols-3">
        {JOB_PLATFORM_KINDS.map(({ id, label, description }) => (
          <div key={id} className={cn(ruledCellClassName, 'flex flex-col gap-2 p-3')}>
            <div>
              <h3 className="font-mono text-xs font-semibold text-pcnGreen">--{label}</h3>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <ul className="flex flex-col gap-1 font-mono text-xs">
              {jobPlatforms[id].map((platform) => (
                <li key={platform.name}>
                  <a
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex group items-baseline gap-1.5 text-foreground/85 transition-colors hover:text-pcnGreen"
                  >
                    <span className="shrink-0">{platform.name}</span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-3 shrink-0 self-center text-pcnGreen-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                    <span className="truncate text-[11px] text-muted-foreground">
                      {platform.note}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </RuledGrid>
    </section>
  );
}
