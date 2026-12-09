import Link from 'next/link';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { ruledCellClassName } from '@/components/ui/ruled-grid';
import { cn } from '@/lib/utils';

// The building blocks of the admin dashboards (/admin, /admin/mcp): a KPI cell for a RuledGrid
// and a terminal-style panel with a title, a command and an optional link.

const relativeFormat = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'short' });

/** "hace 5 min", "hace 3 h", "hace 2 días". */
export const timeAgo = (date: Date) => {
  const minutes = Math.round((date.getTime() - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relativeFormat.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 48) return relativeFormat.format(hours, 'hour');
  return relativeFormat.format(Math.round(hours / 24), 'day');
};

export const Kpi = ({
  label,
  value,
  hint,
  href,
  alert,
}: {
  label: string;
  value: string | number;
  hint: string;
  href?: string;
  alert?: boolean;
}) => {
  const body = (
    <>
      <p className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
        {alert && <AlertTriangle className="size-3 text-red-400" aria-label="Requiere atención" />}
        {label}
      </p>
      <p
        className={cn(
          'font-mono text-2xl font-semibold tabular-nums',
          alert ? 'text-red-400' : 'text-pcnGreen text-glow',
        )}
      >
        {value}
      </p>
      <p className="truncate font-mono text-[10px] text-muted-foreground/70">{hint}</p>
    </>
  );
  const className = cn(ruledCellClassName, 'relative block px-3 py-2.5', alert && 'bg-red-500/6');
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link
      href={href}
      className={cn(
        className,
        'group hover:shadow-[inset_2px_0_0_#04f4be]',
        alert && 'hover:shadow-[inset_2px_0_0_#f87171]',
      )}
    >
      {body}
      <ChevronRight className="absolute top-2.5 right-2 size-3.5 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-pcnGreen" />
    </Link>
  );
};

export const Panel = ({
  title,
  command,
  href,
  linkLabel = 'abrir',
  id,
  children,
  className,
}: {
  title: string;
  command: string;
  href?: string;
  linkLabel?: string;
  id?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section id={id} className={cn('min-w-0 scroll-mt-20 border border-pcnGreen-200', className)}>
    <header className="flex items-center gap-3 border-b border-pcnGreen-200 bg-pcnGreen/[0.03] px-3 py-1.5 font-mono text-[11px]">
      <h2 className="font-semibold tracking-widest text-pcnGreen uppercase">{title}</h2>
      <span className="min-w-0 truncate text-muted-foreground">
        <span className="text-pcnGreen-600">$ </span>
        {command}
      </span>
      {href && (
        <Link
          href={href}
          className="ml-auto flex shrink-0 items-center gap-0.5 text-pcnGreen-700 hover:text-pcnGreen"
        >
          {linkLabel}
          <ChevronRight className="size-3" />
        </Link>
      )}
    </header>
    <div className="p-3">{children}</div>
  </section>
);
