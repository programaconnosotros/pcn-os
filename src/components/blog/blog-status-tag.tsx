import { cn } from '@/lib/utils';
import { BLOG_STATUS_LABELS } from '@/schemas/blog-schema';

export type BlogStatusValue = keyof typeof BLOG_STATUS_LABELS;

const STATUS_CLASS: Record<BlogStatusValue, string> = {
  PENDING: 'border-amber-400/60 text-amber-300',
  APPROVED: 'border-pcnGreen-600 text-pcnGreen',
  REJECTED: 'border-red-400/50 text-red-400',
};

export function BlogStatusTag({
  status,
  className,
}: {
  status: BlogStatusValue;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase',
        STATUS_CLASS[status],
        className,
      )}
    >
      {BLOG_STATUS_LABELS[status]}
    </span>
  );
}
