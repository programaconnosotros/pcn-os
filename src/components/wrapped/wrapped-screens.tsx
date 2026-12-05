import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type {
  CharlasScreen,
  CierreScreen,
  ComunidadScreen,
  ConsejosScreen,
  ConvocanteScreen,
  ConversacionesScreen,
  EventosScreen,
  LinksScreen,
  OpinionesScreen,
  PortadaScreen,
  RepoScreen,
  TemasScreen,
  WrappedScreen,
} from '@/lib/wrapped/screens';
import type { TitleSize } from '@/lib/wrapped/format';
import {
  BigStat,
  FortuneCard,
  ListRow,
  MonthBars,
  MonthLine,
  OpinionCard,
  RankBars,
  RepoRow,
  ScreenTitle,
  Squares,
  StanceBar,
  StanceLegend,
  StatGroup,
  WeekBars,
} from './wrapped-parts';

// The twelve screens, each a short composition of the shared pieces. None draws the frame
// (progress bar, command line, navigation): that is WrappedStory's, once for all of them.

const Logo = ({ className }: { className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/logo.webp" alt="programaConNosotros" className={className} />
);

// Extra space under the first piece in mobile, as the first child of the wrapper that dissolves.
const HEADER_MARGIN: Record<number, string> = {
  [-1]: '[&>:first-child]:-mb-px wide:[&>:first-child]:mb-0',
  0: '',
  8: '[&>:first-child]:mb-2 compact:[&>:first-child]:mb-0 wide:[&>:first-child]:mb-0',
  12: '[&>:first-child]:mb-3 compact:[&>:first-child]:mb-0 wide:[&>:first-child]:mb-0',
  14: '[&>:first-child]:mb-3.5 compact:[&>:first-child]:mb-0 wide:[&>:first-child]:mb-0',
  16: '[&>:first-child]:mb-4 compact:[&>:first-child]:mb-1 wide:[&>:first-child]:mb-0',
};

/**
 * Where the pieces of a screen go. In mobile everything is one column; in the large design
 * (`wide:`, see globals.css) the first group (the headline figures) is a column and the rest
 * fills the other one, both centered vertically. From `full:` that first column is 400px; below it
 * (`snug:`) it is as wide as its content, between 252 and 400px, and the gap is smaller, so the
 * other column keeps its room in a window. The two wrappers dissolve in mobile (`contents`), so
 * the pieces keep the column's gap and the `order` they ask for.
 */
const Layout = ({
  gap,
  headerGap = 0,
  dense = false,
  left,
  right,
  leftClassName,
  rightClassName,
}: {
  /** Space between the pieces of the mobile column. */
  gap: string;
  /** Extra space under the first group in mobile (that column's gap is smaller than this one). */
  headerGap?: number;
  dense?: boolean;
  left: ReactNode;
  right?: ReactNode;
  leftClassName?: string;
  rightClassName?: string;
}) => (
  <div
    className={cn(
      'flex min-h-0 grow flex-col wide:flex-row wide:items-center wide:pt-0 snug:gap-6 full:gap-[72px]',
      dense ? 'pt-0' : 'pt-2 compact:pt-0',
      gap,
    )}
  >
    <div
      className={cn(
        'contents wide:flex wide:shrink-0 wide:flex-col snug:w-fit snug:max-w-[400px] snug:min-w-[252px] full:w-[400px]',
        HEADER_MARGIN[headerGap],
        leftClassName,
      )}
    >
      {left}
    </div>
    {right && (
      <div
        className={cn('contents wide:flex wide:min-w-0 wide:flex-1 wide:flex-col', rightClassName)}
      >
        {right}
      </div>
    )}
  </div>
);

/** The headline group of a screen: its heading and the figures under it. */
const Header = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('flex flex-col gap-3.5 wide:gap-4 compact:gap-2', className)}>{children}</div>
);

const Note = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('text-[12px] text-[#b5b5b5]', className)}>{children}</div>
);

export const PortadaBody = ({ screen }: { screen: PortadaScreen }) => (
  <div className="flex min-h-0 grow flex-col justify-center gap-8 wide:flex-row wide:items-center snug:gap-6 full:gap-[88px] compact:gap-4">
    <div className="flex flex-col gap-4 wide:shrink-0 snug:w-fit snug:max-w-[480px] full:w-[480px] compact:gap-3">
      <Logo className="size-24 wide:size-[140px] compact:size-14" />
      <ScreenTitle>{screen.title}</ScreenTitle>
      <h2 className="text-[36px] leading-[1.1] font-bold wide:text-[60px]">{screen.headline}</h2>
      <p className="text-[15px] leading-normal text-[#b5b5b5]">{screen.tagline}</p>
    </div>
    <div className="flex flex-col gap-3.5 wide:min-w-0 wide:flex-1">
      <div className="text-[14px] text-[#8a8a8a]">
        <span className="text-pcnGreen">~/pcn $</span> {screen.treeCommand}
      </div>
      <div className="flex flex-col gap-1.5">
        {screen.branches.map((branch, index) => (
          <div key={branch} className="text-[14px]">
            <span className="text-[#8a8a8a]">
              {index === screen.branches.length - 1 ? '└──' : '├──'}
            </span>{' '}
            {branch}
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const EventosBody = ({ screen }: { screen: EventosScreen }) => (
  <Layout
    gap="gap-[22px] compact:gap-3"
    left={
      <Header className="gap-4 compact:gap-2">
        <ScreenTitle>{screen.title}</ScreenTitle>
        {/* Compact: the photos next to the headline figure, not under it. */}
        <div className="flex flex-col gap-4 wide:flex-col wide:items-stretch compact:flex-row compact:items-end compact:gap-7">
          <BigStat stat={screen.hero} size={64} largeLabel />
          <BigStat stat={screen.photos} size={32} />
        </div>
      </Header>
    }
    right={
      screen.rows.length > 0 && (
        <div className="flex flex-col">
          {screen.rows.map(({ title, place, date, photos }) => (
            <div
              key={title}
              className="flex flex-col gap-0.5 border-b border-[#262626] py-1 wide:gap-[3px] wide:py-[5px] compact:gap-0 compact:py-px"
            >
              <div className="flex justify-between gap-3 text-[13px]">
                <div className="min-w-0 truncate">{title}</div>
                <div className="whitespace-nowrap text-[#8a8a8a]">{date}</div>
              </div>
              <div className="flex justify-between gap-3 text-[11px] text-[#8a8a8a]">
                <div className="min-w-0 truncate">{place}</div>
                <div className="whitespace-nowrap text-[#b5b5b5]">{photos}</div>
              </div>
            </div>
          ))}
          {screen.more && <div className="pt-1.5 text-[11px] text-[#8a8a8a]">{screen.more}</div>}
        </div>
      )
    }
  />
);

// The name of the event by steps (see titleSize): each fits its longest word in the column.
const NAME_SIZES: Record<TitleSize, string> = {
  xl: 'text-[34px] wide:text-[56px]',
  lg: 'text-[28px] wide:text-[46px]',
  md: 'text-[24px] wide:text-[34px]',
  // Past this step there is nothing smaller to go to: only here a word may break.
  sm: 'text-[20px] wide:text-[26px] break-words',
};

export const ConvocanteBody = ({ screen }: { screen: ConvocanteScreen }) => (
  <Layout
    gap="gap-[22px] compact:gap-3"
    // Without a photo or a flyer the text is alone: centered, not next to an empty half.
    leftClassName={
      screen.photoUrl || screen.flyerUrl
        ? undefined
        : 'wide:mx-auto snug:w-full snug:max-w-[640px] snug:min-w-0 full:w-full full:max-w-[640px]'
    }
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <div className="text-[16px] text-[#b5b5b5]">{screen.subtitle}</div>
        <h2 className={cn(NAME_SIZES[screen.nameSize], 'leading-[1.1] font-bold')}>
          {screen.name}
        </h2>
        <div className="text-[13px] text-[#8a8a8a]">{screen.meta}</div>
        <div className="flex gap-8">
          {screen.stats.map((stat) => (
            <BigStat key={stat.label} stat={stat} size={48} />
          ))}
        </div>
      </Header>
    }
    right={
      screen.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={screen.photoUrl}
          alt=""
          className="h-[300px] w-full object-cover wide:h-[440px] compact:h-[220px]"
        />
      ) : (
        screen.flyerUrl && (
          // The flyer whole, whatever its shape.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={screen.flyerUrl}
            alt=""
            className="h-[300px] w-full object-contain wide:h-[440px] compact:h-[220px]"
          />
        )
      )
    }
  />
);

export const CharlasBody = ({ screen }: { screen: CharlasScreen }) => (
  <Layout
    gap="gap-5"
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={64} others={screen.stats} />
      </Header>
    }
    right={
      screen.groups.length > 0 && (
        <div className="flex flex-col gap-2.5 wide:gap-4">
          {screen.groups.map(({ title, date, talks }, groupIndex) => (
            <div key={groupIndex} className="flex flex-col gap-1.5 wide:gap-2">
              <div className="flex justify-between gap-3 text-[12px]">
                <div className="text-pcnGreen">{title}</div>
                <div className="whitespace-nowrap text-[#8a8a8a]">{date}</div>
              </div>
              <div className="flex flex-col gap-1.5 wide:gap-2">
                {talks.map((talk, talkIndex) => (
                  <div
                    key={talkIndex}
                    className="flex flex-col gap-0.5 border-l border-[#262626] pl-3"
                  >
                    <div className="line-clamp-3 text-[13px] leading-[1.35]">{talk.title}</div>
                    <div className="text-[11px] text-[#8a8a8a]">{talk.speakers}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {screen.more && <div className="text-[11px] text-[#8a8a8a]">{screen.more}</div>}
        </div>
      )
    }
  />
);

export const ConversacionesBody = ({ screen }: { screen: ConversacionesScreen }) => (
  <Layout
    gap="gap-5 compact:gap-2.5"
    headerGap={8}
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
        {screen.range && <div className="text-[12px] text-[#8a8a8a]">{screen.range}</div>}
      </Header>
    }
    rightClassName="wide:gap-5"
    right={
      <>
        {screen.chart && (
          <div className="flex flex-col gap-4 compact:gap-2">
            <MonthBars ariaLabel={screen.chart.ariaLabel} bars={screen.chart.bars} />
            {screen.peak && (
              <Note>
                pico:{' '}
                <span className="font-bold text-pcnGreen">
                  {screen.peak.month}, {screen.peak.count}
                </span>
              </Note>
            )}
          </div>
        )}
        {screen.busiest.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Note>{screen.busiestHeading}</Note>
            <div className="flex flex-col">
              {screen.busiest.map(({ title, voices }, index) => (
                <ListRow key={index} trailing={voices} className="py-[7px] compact:py-1">
                  <div className="line-clamp-2 min-w-0 wide:line-clamp-1">{title}</div>
                </ListRow>
              ))}
            </div>
          </div>
        )}
      </>
    }
  />
);

export const TemasBody = ({ screen }: { screen: TemasScreen }) => {
  const { hero, stats, chart, comparison, tops } = screen;
  return (
    <Layout
      gap="gap-5 compact:gap-2.5"
      headerGap={8}
      leftClassName="wide:gap-7"
      rightClassName="wide:gap-7"
      left={
        <>
          <Header>
            <ScreenTitle>{screen.title}</ScreenTitle>
            {hero ? (
              <StatGroup hero={hero} heroSize={80} others={stats} />
            ) : (
              <div className="flex items-end gap-7 wide:gap-8">
                {stats.map((stat) => (
                  <BigStat key={stat.label} stat={stat} size={32} />
                ))}
              </div>
            )}
          </Header>
          {comparison && (
            <div className="order-3 flex flex-col gap-2.5 wide:order-none compact:gap-1.5">
              <div className="text-[13px] text-[#b5b5b5]">{comparison.heading}</div>
              <div className="flex items-end gap-4">
                <div className="flex flex-col gap-1.5 text-[#8a8a8a] compact:gap-1">
                  <div className="text-[48px] leading-none font-bold wide:text-[64px] compact:text-[32px]">
                    {comparison.from.value}
                  </div>
                  <div className="text-[12px]">{comparison.from.label}</div>
                </div>
                <div className="text-[24px] leading-[1.2] text-[#8a8a8a] wide:text-[32px] compact:text-[18px]">
                  &rarr;
                </div>
                <div className="flex flex-col gap-1.5 compact:gap-1">
                  <div className="text-[48px] leading-none font-bold text-pcnGreen wide:text-[64px] compact:text-[32px]">
                    {comparison.to.value}
                  </div>
                  <div className="text-[12px] text-[#b5b5b5]">{comparison.to.label}</div>
                </div>
              </div>
            </div>
          )}
        </>
      }
      right={
        <>
          {chart && (
            <div className="order-2 wide:order-none">
              <RankBars ariaLabel={chart.ariaLabel} bars={chart.bars} variant="topics" />
            </div>
          )}
          {tops && (
            <div className="order-4 flex gap-5 wide:order-none wide:gap-10">
              {[tops.previous, tops.current].map(
                (top, column) =>
                  top && (
                    <div key={top.heading} className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <Note>{top.heading}</Note>
                      <div className="flex flex-col">
                        {top.rows.map(({ label, value }, index) => (
                          <div
                            key={label}
                            className="flex justify-between gap-3 border-b border-[#262626] py-1.5 text-[13px] compact:py-1"
                          >
                            <div
                              className={
                                column === 1 && index === 0 ? 'text-pcnGreen' : 'text-[#e5e5e5]'
                              }
                            >
                              {label}
                            </div>
                            <div className="text-[#8a8a8a]">{value}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ),
              )}
            </div>
          )}
        </>
      }
    />
  );
};

export const OpinionesBody = ({ screen }: { screen: OpinionesScreen }) => (
  <Layout
    gap="gap-3 compact:gap-1.5"
    headerGap={12}
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
        {screen.stance && (
          <StanceBar ariaLabel={screen.stance.ariaLabel} parts={screen.stance.parts} />
        )}
      </Header>
    }
    rightClassName="wide:gap-3"
    right={
      (screen.cards.length > 0 || screen.newThisYear) && (
        <>
          {screen.cards.map((card) => (
            <OpinionCard key={card.heading} card={card} />
          ))}
          {screen.newThisYear && (
            <Note>
              <span className="font-bold text-pcnGreen">nuevas este año:</span> {screen.newThisYear}
            </Note>
          )}
          {screen.legend.length > 0 && <StanceLegend items={screen.legend} />}
        </>
      )
    }
  />
);

export const LinksBody = ({ screen }: { screen: LinksScreen }) => (
  <Layout
    gap="gap-[34px] compact:gap-3"
    rightClassName="wide:gap-7"
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
        {screen.summary && (
          <Note>
            <span className="font-bold text-pcnGreen">{screen.summary.count}</span>{' '}
            {screen.summary.rest}
          </Note>
        )}
      </Header>
    }
    right={
      <>
        {screen.sites && (
          <RankBars ariaLabel={screen.sites.ariaLabel} bars={screen.sites.bars} variant="sites" />
        )}
        {screen.monthly && (
          <div className="flex flex-col gap-3.5 border-t border-[#262626] pt-[18px] compact:gap-2 compact:pt-2.5">
            <div className="flex justify-between text-[12px] text-[#b5b5b5]">
              <div>links por mes</div>
              <div>
                pico: <span className="font-bold text-pcnGreen">{screen.monthly.peakMonth}</span>
              </div>
            </div>
            <MonthLine
              ariaLabel={screen.monthly.ariaLabel}
              values={screen.monthly.values}
              labels={screen.monthly.labels}
              peakIndex={screen.monthly.peakIndex}
            />
          </div>
        )}
      </>
    }
  />
);

const GREEN = '#04f4be';
const OFF = '#262626';

export const ConsejosBody = ({ screen }: { screen: ConsejosScreen }) => {
  const { ofTen, fortunes } = screen;
  return (
    <Layout
      gap="gap-4 compact:gap-2"
      headerGap={-1}
      dense
      // Below `broad:` the column is narrower and the fortunes take more lines: tighter.
      rightClassName="wide:gap-3 broad:gap-[18px]"
      left={
        <Header className="compact:gap-1.5">
          <ScreenTitle>{screen.title}</ScreenTitle>
          <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
          <div className="text-[12px] text-[#8a8a8a]">{screen.origin}</div>
        </Header>
      }
      right={
        (ofTen || fortunes.length > 0) && (
          <>
            {ofTen && (
              <>
                <div className="flex flex-col gap-2 compact:gap-1">
                  <div className="text-[40px] leading-[1.05] font-bold wide:text-[48px] broad:text-[64px] compact:text-[28px]">
                    <span className="text-pcnGreen">{ofTen.value}</span> de cada{' '}
                    <span className="text-pcnGreen">10</span>
                  </div>
                  <div className="text-[13px] leading-[1.4] text-[#b5b5b5] wide:text-[16px]">
                    {ofTen.label}
                  </div>
                </div>
                <Squares
                  colors={Array.from({ length: 10 }, (_, index) =>
                    index < ofTen.value ? GREEN : OFF,
                  )}
                  ariaLabel={`${ofTen.value} de cada 10`}
                  squareClassName="size-7 compact:size-3.5 wide:size-9 broad:size-11"
                  className="gap-[5px] wide:gap-2"
                />
                <div className="flex items-stretch gap-1.5 broad:items-center broad:gap-3">
                  {ofTen.boxes.map((box, index) => (
                    <div key={box.label} className="contents">
                      {index > 0 && (
                        <div className="hidden text-[20px] text-[#8a8a8a] broad:block">&rarr;</div>
                      )}
                      <div
                        className={cn(
                          'flex min-w-0 flex-1 flex-col gap-1.5 border px-2 py-2.5 wide:p-2.5 broad:p-3.5 compact:gap-1 compact:py-1.5',
                          index === ofTen.boxes.length - 1
                            ? 'border-[rgba(4,244,190,0.4)]'
                            : 'border-[#262626]',
                        )}
                      >
                        <div
                          className={cn(
                            'text-[26px] leading-none font-bold wide:text-[40px] compact:text-[20px]',
                            index === ofTen.boxes.length - 1 ? 'text-pcnGreen' : 'text-[#e5e5e5]',
                          )}
                        >
                          {box.value}
                        </div>
                        <div className="text-[11px] leading-[1.35] text-[#b5b5b5] broad:text-[13px]">
                          {box.label}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {fortunes.length > 0 && (
              // Compact: the consejos share what is left of the screen, and one that doesn't fit
              // whole wraps to a second column, out of sight. Never half a consejo.
              <div
                data-wrapped-fortunes
                className="flex flex-col gap-2.5 compact:min-h-0 compact:flex-1 compact:flex-wrap compact:content-start compact:gap-2 compact:overflow-hidden"
              >
                {fortunes.map((fortune) => (
                  <FortuneCard key={fortune.hash} fortune={fortune} />
                ))}
              </div>
            )}
          </>
        )
      }
    />
  );
};

const PEOPLE_NUMBER_SIZES = [
  'text-[96px] wide:text-[128px]',
  'text-[64px] wide:text-[88px]',
  'text-[44px] wide:text-[60px]',
];

export const ComunidadBody = ({ screen }: { screen: ComunidadScreen }) => (
  <Layout
    gap="gap-3 compact:gap-2"
    headerGap={16}
    rightClassName="wide:gap-3"
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
      </Header>
    }
    right={
      <>
        <Note>{screen.heading}</Note>
        <div className="flex flex-col">
          {screen.blocks.map(({ value, label, featured }, index) => (
            <div
              key={label}
              className="flex flex-col gap-2 border-t border-[#262626] py-3 wide:py-4 compact:py-2"
            >
              <div className="flex items-baseline gap-3.5 wide:gap-5">
                <div
                  className={cn(
                    PEOPLE_NUMBER_SIZES[index],
                    'leading-[0.95] font-bold',
                    featured ? 'text-pcnGreen' : 'text-[#e5e5e5]',
                  )}
                >
                  {value}
                </div>
                <div className="text-[13px] leading-[1.3] text-[#b5b5b5] wide:text-[16px]">
                  {label}
                </div>
              </div>
              <Squares
                colors={Array.from({ length: value }, () => 'rgba(4, 244, 190, 0.55)')}
                ariaLabel={String(value)}
                squareClassName="size-1.5 wide:size-2"
                className="flex-wrap gap-0.5"
              />
            </div>
          ))}
        </div>
      </>
    }
  />
);

export const RepoBody = ({ screen }: { screen: RepoScreen }) => (
  <Layout
    gap="gap-3.5"
    headerGap={14}
    rightClassName="wide:gap-3.5"
    left={
      <Header>
        <ScreenTitle>{screen.title}</ScreenTitle>
        <StatGroup hero={screen.hero} heroSize={72} others={screen.stats} />
      </Header>
    }
    right={
      <>
        {screen.weekly && (
          <>
            <Note>{screen.weekly.heading}</Note>
            <WeekBars ariaLabel={screen.weekly.ariaLabel} values={screen.weekly.values} />
          </>
        )}
        <div className="flex flex-col gap-3.5 wide:gap-[18px]">
          {screen.rows.map((row) => (
            <RepoRow key={row.label} stat={row} />
          ))}
        </div>
        {screen.codeLine && <Note>{screen.codeLine}</Note>}
      </>
    }
  />
);

export const CierreBody = ({
  screen,
  onRestart,
}: {
  screen: CierreScreen;
  onRestart: () => void;
}) => (
  <Layout
    gap="gap-[22px] compact:gap-3"
    left={
      <div className="flex flex-col gap-3 wide:gap-4 compact:gap-2">
        <Logo className="size-14 wide:size-24 compact:size-10" />
        <div className="text-[96px] leading-[0.9] font-bold text-pcnGreen wide:text-[168px] compact:text-[64px]">
          {screen.year}
        </div>
        <div className="text-[16px] font-bold wide:text-[22px]">{screen.name}</div>
        {screen.theme && (
          <div className="text-[13px] text-[#b5b5b5] wide:text-[15px]">
            tema del año: <span className="font-bold text-pcnGreen">{screen.theme}</span>
          </div>
        )}
      </div>
    }
    right={
      <>
        <div className="grid grid-cols-1 gap-3 wide:grid-cols-2 wide:gap-[22px] compact:gap-1.5">
          {screen.grid.map(({ value, label }) => (
            <div key={label} className="flex items-baseline gap-2.5">
              <div className="min-w-14 text-[26px] leading-none font-bold wide:text-[36px] snug:min-w-16 full:min-w-[84px] compact:text-[20px]">
                {value}
              </div>
              <div className="text-[12px] text-[#b5b5b5] wide:text-[14px]">{label}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#262626] pt-3.5 compact:pt-2.5">
          <div className="text-[12px] text-[#8a8a8a]">{screen.site}</div>
          <button
            type="button"
            onClick={onRestart}
            className="min-h-11 cursor-pointer bg-pcnGreen px-5 text-[15px] font-bold text-black"
          >
            verDeNuevo();
          </button>
        </div>
      </>
    }
    rightClassName="wide:gap-[22px]"
  />
);

/** The squares that fit a line of an opinion card in the narrowest design of a phone (384px). */
const OPINION_SQUARES_PER_LINE = 20;

const COMPACT_BELOW: Partial<Record<WrappedScreen['kind'], number>> = {
  portada: 690,
  convocante: 710,
  conversaciones: 780,
  temas: 780,
  opiniones: 820,
  links: 780,
  consejos: 840,
  comunidad: 650,
  cierre: 780,
};

/**
 * The height, in the design of a phone, under which a screen no longer fits as it is and
 * tightens up: less air and smaller figures, same content (the `compact:` variant of
 * globals.css, which lists these heights). Measured with the data of 2026 between 360 and
 * 430 px wide, and rounded up.
 * Eventos depends on how long its list is (36 px a row, up to twelve and the line of the rest).
 * Opiniones depends on its strips of squares: 820 is for one technology a card with squares
 * that fit a line, each strip under its name at most. With a tie (a card with two strips) or a
 * strip longer than a line it is taller: 940 is for two tied technologies of 24 moments.
 * Charlas and Repo fit down to 620 px as they are: undefined.
 */
export const compactBelow = (screen: WrappedScreen): number | undefined => {
  if (screen.kind === 'opiniones') {
    const rows = screen.cards.flatMap((card) => card.rows);
    const plain =
      rows.length <= screen.cards.length &&
      rows.every(({ colors }) => colors.length <= OPINION_SQUARES_PER_LINE);
    return plain ? COMPACT_BELOW.opiniones : 940;
  }
  if (screen.kind !== 'eventos') return COMPACT_BELOW[screen.kind];
  const lines = screen.rows.length + (screen.more ? 1 : 0);
  return lines <= 9 ? 690 : lines <= 11 ? 780 : 840;
};

/** The body of `screen`, whichever it is. */
export const WrappedScreenBody = ({
  screen,
  onRestart,
}: {
  screen: WrappedScreen;
  onRestart: () => void;
}) => {
  switch (screen.kind) {
    case 'portada':
      return <PortadaBody screen={screen} />;
    case 'eventos':
      return <EventosBody screen={screen} />;
    case 'convocante':
      return <ConvocanteBody screen={screen} />;
    case 'charlas':
      return <CharlasBody screen={screen} />;
    case 'conversaciones':
      return <ConversacionesBody screen={screen} />;
    case 'temas':
      return <TemasBody screen={screen} />;
    case 'opiniones':
      return <OpinionesBody screen={screen} />;
    case 'links':
      return <LinksBody screen={screen} />;
    case 'consejos':
      return <ConsejosBody screen={screen} />;
    case 'comunidad':
      return <ComunidadBody screen={screen} />;
    case 'repo':
      return <RepoBody screen={screen} />;
    case 'cierre':
      return <CierreBody screen={screen} onRestart={onRestart} />;
  }
};
