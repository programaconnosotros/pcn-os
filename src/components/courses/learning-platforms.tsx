import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { learningPlatforms } from '@/data/recommended-courses';

/** Platforms the community recommends for going deeper than a single course. */
export function LearningPlatforms() {
  return (
    <section aria-labelledby="plataformas" className="mt-8 mb-14">
      <h2
        id="plataformas"
        className="mb-2 scroll-mt-20 font-mono text-[11px] tracking-[0.2em] text-pcnGreen-600 uppercase"
      >
        <span className="text-pcnGreen-300">{'// '}</span>
        para ir más a fondo
      </h2>
      <ul className="divide-y divide-pcnGreen-200 border border-pcnGreen-200">
        {learningPlatforms.map((platform) => (
          <li key={platform.name}>
            <a
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex group flex-col gap-3 p-4 transition-colors hover:bg-pcnGreen/[0.04] sm:flex-row sm:items-center"
            >
              <Image
                src={platform.logo}
                alt={`logo de ${platform.name}`}
                width={40}
                height={40}
                className="size-10 shrink-0 rounded-sm border border-pcnGreen-300 bg-white"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2 font-mono text-sm font-semibold group-hover:text-pcnGreen">
                  {platform.name}
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {platform.pricing}
                  </span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {platform.description}
                </span>
                <span className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                  {platform.highlights.map((highlight) => (
                    <span
                      key={highlight}
                      className="rounded-sm border border-pcnGreen-200 px-1.5 py-0.5 text-pcnGreen-700"
                    >
                      {highlight}
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-pcnGreen">
                visitar <ArrowUpRight className="size-3.5" />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
