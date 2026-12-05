import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Fortune } from '@/lib/wrapped/consejos';
import type {
  MonthBar,
  OpinionCardData,
  RankedBar,
  StanceColor,
  Stat,
} from '@/lib/wrapped/screens';

// The pieces the twelve screens of the wrapped are made of. They hold no state and take strings
// and numbers already worded by src/lib/wrapped/screens.ts.

const GREEN = '#04f4be';
const GREEN_SOFT = 'rgba(4, 244, 190, 0.4)';

/** Screen heading: `// eventos`. */
export const ScreenTitle = ({ children }: { children: ReactNode }) => (
  <div className="text-[14px] text-pcnGreen">{children}</div>
);

const HERO_SIZES = {
  64: 'text-[64px] compact:text-[44px] wide:text-[168px]',
  72: 'text-[72px] compact:text-[44px] wide:text-[168px]',
  80: 'text-[80px] compact:text-[44px] wide:text-[168px]',
} as const;

const SIZES = {
  ...HERO_SIZES,
  48: 'text-[48px] compact:text-[36px]',
  32: 'text-[32px] compact:text-[24px]',
} as const;

export type BigStatSize = keyof typeof SIZES;

/**
 * A big figure with its label under it. A number counts up from zero when the screen comes in
 * (the entrance of the frame does it, see terminal-entrance.ts).
 */
export const BigStat = ({
  stat,
  size,
  largeLabel = false,
}: {
  stat: { value: number | string; label: string };
  size: BigStatSize;
  /** The label stays at 16px in mobile too (the Eventos headline). */
  largeLabel?: boolean;
}) => {
  const isHero = size in HERO_SIZES;
  return (
    <div
      className={cn(
        'flex flex-col',
        largeLabel
          ? 'gap-2 compact:gap-1'
          : isHero
            ? 'gap-1.5 wide:gap-2 compact:gap-1'
            : 'gap-1.5 compact:gap-1',
      )}
    >
      <div className={cn(SIZES[size], 'leading-none font-bold')}>{stat.value}</div>
      <div
        className={cn(
          'text-[#b5b5b5]',
          largeLabel ? 'text-[16px]' : isHero ? 'text-[12px] wide:text-[16px]' : 'text-[12px]',
        )}
      >
        {stat.label}
      </div>
    </div>
  );
};

/**
 * The headline figure and the smaller ones next to it. In mobile they share a row, bottoms
 * aligned; in the large design the headline is on top and the rest below it.
 */
export const StatGroup = ({
  hero,
  heroSize,
  others,
}: {
  hero: { value: number | string; label: string };
  heroSize: 64 | 72 | 80;
  others: Stat[];
}) => (
  <div className="flex items-end gap-7 wide:flex-col wide:items-start wide:gap-4 compact:gap-5">
    <BigStat stat={hero} size={heroSize} />
    {others.length > 0 && (
      <div className="contents wide:flex wide:items-end wide:gap-8">
        {others.map((stat) => (
          <BigStat key={stat.label} stat={stat} size={32} />
        ))}
      </div>
    )}
  </div>
);

/** One horizontal row of a list: text on the left, a secondary figure on the right. */
export const ListRow = ({
  children,
  trailing,
  className,
}: {
  children: ReactNode;
  trailing: ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      'flex justify-between gap-4 border-b border-[#262626] text-[12px] leading-[1.35]',
      className,
    )}
  >
    {children}
    <div className="whitespace-nowrap text-[#8a8a8a]">{trailing}</div>
  </div>
);

const barWidth = (value: number, max: number) => (max > 0 ? `${(value / max) * 100}%` : '0%');

/**
 * Horizontal ranking bars: the first one in solid green, the rest softer, each as long as its
 * share of the first. `variant` picks the proportions of the topics chart or the sites chart.
 */
export const RankBars = ({
  ariaLabel,
  bars,
  variant,
}: {
  ariaLabel: string;
  bars: RankedBar[];
  variant: 'topics' | 'sites';
}) => {
  const max = Math.max(1, ...bars.map(({ value }) => value));
  const topics = variant === 'topics';
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={cn(
        'flex flex-col',
        topics ? 'gap-[9px] wide:gap-4 compact:gap-1.5' : 'gap-[18px] wide:gap-4 compact:gap-2',
      )}
    >
      {bars.map(({ label, value }, index) => (
        <div
          key={label}
          className={cn(
            'flex items-center gap-3',
            topics ? 'text-[13px]' : 'text-[12px] wide:text-[13px]',
          )}
        >
          <div
            className={cn(
              'shrink-0 overflow-hidden text-ellipsis whitespace-nowrap',
              topics ? 'w-[104px] wide:w-[130px]' : 'w-[172px] wide:w-[200px]',
              index === 0 ? 'text-[#e5e5e5]' : 'text-[#b5b5b5]',
            )}
          >
            {label}
          </div>
          <div className="h-3.5 min-w-0 flex-1">
            <div
              className="h-full"
              style={{
                width: barWidth(value, max),
                background: index === 0 ? GREEN : GREEN_SOFT,
              }}
            />
          </div>
          <div
            className={cn(
              'shrink-0 text-right',
              topics ? 'w-8' : 'w-7',
              index === 0 ? 'font-bold text-[#e5e5e5]' : 'text-[#8a8a8a]',
            )}
          >
            {value}
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * One column per month with its figure on top and its initials below; the peak in solid green
 * with a bold figure. A month without data draws no bar and no figure.
 */
export const MonthBars = ({ ariaLabel, bars }: { ariaLabel: string; bars: MonthBar[] }) => {
  const max = Math.max(1, ...bars.map(({ value }) => value));
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex min-h-[160px] items-end gap-1.5 text-[11px] wide:min-h-[230px] compact:min-h-[112px]"
    >
      {bars.map(({ label, value, peak }) => (
        <div key={label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          {value > 0 && (
            <>
              <div className={peak ? 'font-bold text-[#e5e5e5]' : 'text-[#8a8a8a]'}>{value}</div>
              <div
                className="h-[calc(var(--ratio)*110px)] w-full wide:h-[calc(var(--ratio)*180px)] compact:h-[calc(var(--ratio)*64px)]"
                style={
                  {
                    '--ratio': value / max,
                    background: peak ? GREEN : GREEN_SOFT,
                  } as CSSProperties
                }
              />
            </>
          )}
          <div className="text-[#8a8a8a]">{label}</div>
        </div>
      ))}
    </div>
  );
};

/** One thin bar per week; a week without commits is a dark hairline. */
export const WeekBars = ({ ariaLabel, values }: { ariaLabel: string; values: number[] }) => {
  const max = Math.max(1, ...values);
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex h-[110px] items-end gap-0.5 wide:h-40 wide:gap-[3px]"
    >
      {values.map((value, week) => (
        <div
          key={week}
          className="min-h-px flex-1"
          style={{ height: barWidth(value, max), background: value > 0 ? GREEN : '#262626' }}
        />
      ))}
    </div>
  );
};

const LINE_SIZES = [
  { width: 330, height: 140, className: 'wide:hidden' },
  { width: 540, height: 120, className: 'hidden wide:block' },
] as const;

/** The line of figures by month (one point each), the peak marked with its figure. */
export const MonthLine = ({
  ariaLabel,
  values,
  labels,
  peakIndex,
}: {
  ariaLabel: string;
  values: number[];
  labels: string[];
  peakIndex: number;
}) => {
  const max = Math.max(1, ...values);
  const step = values.length - 1;
  return (
    <div role="img" aria-label={ariaLabel} className="px-1.5">
      {LINE_SIZES.map(({ width, height, className }) => {
        const points = values.map((value, index) => ({
          x: (index * width) / step,
          y: height - (value / max) * (height - 12),
          value,
        }));
        const line = points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const peak = points[peakIndex];
        return (
          <svg
            key={width}
            aria-hidden
            viewBox={`0 -18 ${width} ${height + 18}`}
            className={cn('block w-full overflow-visible', className)}
          >
            <polygon
              points={`0,${height} ${line} ${width},${height}`}
              fill="rgba(4, 244, 190, 0.12)"
            />
            <polyline points={line} fill="none" stroke={GREEN} strokeWidth={2} />
            {points.map(({ x, y }, index) =>
              index === peakIndex ? null : (
                <circle key={index} cx={x} cy={y} r={3} fill="#0a8f73" />
              ),
            )}
            <circle cx={peak.x} cy={peak.y} r={5} fill={GREEN} />
            <text x={peak.x} y={0} textAnchor="middle" fill={GREEN} fontSize={12} fontWeight={700}>
              {peak.value}
            </text>
          </svg>
        );
      })}
      <div className="flex justify-between pt-2" aria-hidden>
        {labels.map((label, index) => (
          <div
            key={index}
            className={cn(
              'flex w-0 justify-center text-[11px]',
              index === peakIndex ? 'text-[#e5e5e5]' : 'text-[#8a8a8a]',
            )}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
};

/** A row of squares, one per color. */
export const Squares = ({
  colors,
  ariaLabel,
  squareClassName,
  className,
}: {
  colors: string[];
  ariaLabel: string;
  squareClassName: string;
  className?: string;
}) => (
  <div role="img" aria-label={ariaLabel} className={cn('flex', className)}>
    {colors.map((color, index) => (
      <div key={index} className={squareClassName} style={{ background: color }} />
    ))}
  </div>
);

/** The legend of the stances: a square and its name. */
export const StanceLegend = ({ items }: { items: StanceColor[] }) => (
  <div className="flex gap-4 text-[11px] text-[#b5b5b5]">
    {items.map(({ label, color }) => (
      <div key={label} className="flex items-center gap-1.5">
        <div className="size-2.5" style={{ background: color }} />
        {label}
      </div>
    ))}
  </div>
);

/** The stacked bar of stances, each part as wide as its count, with the counts under it. */
export const StanceBar = ({
  ariaLabel,
  parts,
}: {
  ariaLabel: string;
  parts: { value: number; color: string; label: string }[];
}) => (
  <div className="flex flex-col gap-2 compact:gap-1.5">
    <div role="img" aria-label={ariaLabel} className="flex h-3 gap-0.5">
      {parts.map(({ value, color, label }) => (
        <div key={label} style={{ flex: `${value} 1 0`, background: color }} />
      ))}
    </div>
    <div className="flex gap-5 text-[12px] text-[#b5b5b5]">
      {parts.map(({ value, label }) => (
        <div key={label}>
          <span className="font-bold text-[#e5e5e5]">{value}</span> {label}
        </div>
      ))}
    </div>
  </div>
);

/**
 * A technology (or two) with what the group thought, as a strip of squares per technology. The
 * name and its squares share a line while both fit; when they don't, the name stays whole on its
 * line and the squares go under it, against the right edge. Squares that don't fit the card by
 * themselves take another line instead of leaving it.
 */
export const OpinionCard = ({ card }: { card: OpinionCardData }) => (
  <div className="flex flex-col gap-2 border border-[#262626] p-3.5 wide:p-[18px] compact:gap-1 compact:p-1.5">
    <div className="text-[12px] text-pcnGreen">{card.heading}</div>
    <div className="text-[22px] leading-[1.1] font-bold wide:text-[26px] compact:text-[18px]">
      {card.name}
    </div>
    <div className="text-[12px] text-[#8a8a8a]">{card.detail}</div>
    <div className="flex flex-col gap-1.5 compact:gap-1">
      {card.rows.map(({ name, ariaLabel, colors }) => (
        <div
          key={name}
          data-wrapped-opinion-row
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-[#b5b5b5]"
        >
          <div className="whitespace-nowrap">{name}</div>
          <Squares
            colors={colors}
            ariaLabel={ariaLabel}
            squareClassName="size-3"
            className="ml-auto min-w-0 flex-wrap justify-end gap-[3px]"
          />
        </div>
      ))}
    </div>
  </div>
);

/** A consejo of the day, drawn like the fortune of /consejos (without the link). */
export const FortuneCard = ({ fortune }: { fortune: Fortune }) => (
  <div className="flex w-full flex-col gap-2 border border-[rgba(4,244,190,0.35)] bg-[rgba(4,244,190,0.04)] px-3 py-2.5 compact:gap-1.5 compact:px-2 compact:py-2">
    <div className="flex justify-between text-[11px]">
      <span className="text-[#0a8f73]">$ fortune --consejos</span>
      <span className="text-[rgba(4,244,190,0.7)]">#{fortune.hash}</span>
    </div>
    <div className="line-clamp-5 text-[12px] leading-[1.4] text-[#e5e5e5] wide:text-[13px] broad:line-clamp-4">
      &ldquo;{fortune.content}&rdquo;
    </div>
    <div className="text-[11px] text-[#8a8a8a]">
      — <span className="text-pcnGreen">@{fortune.author}</span>
      {fortune.auto && <span className="ml-3 text-[#0a8f73]">[auto]</span>}
    </div>
  </div>
);

/** A figure with a green bar on its left and a green label: `1094  // commits`. */
export const RepoRow = ({ stat }: { stat: Stat }) => (
  <div className="flex items-baseline gap-3.5 border-l-2 border-pcnGreen py-1 pl-3.5 wide:gap-4 wide:pl-4">
    <div className="min-w-[86px] text-[30px] leading-none font-bold wide:min-w-[110px] wide:text-[36px]">
      {stat.value}
    </div>
    <div className="text-[13px] text-pcnGreen wide:text-[14px]">{stat.label}</div>
  </div>
);
