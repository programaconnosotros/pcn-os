import { render, screen, within } from '@testing-library/react';
import {
  BigStat,
  FortuneCard,
  MonthBars,
  MonthLine,
  OpinionCard,
  RankBars,
  Squares,
  StanceBar,
  WeekBars,
} from './wrapped-parts';

const widthOf = (element: Element) => (element as HTMLElement).style.width;

describe('BigStat', () => {
  it('writes the figure and its label', () => {
    render(<BigStat stat={{ value: 415, label: 'conversaciones' }} size={72} />);
    expect(screen.getByText('415')).toBeInTheDocument();
    expect(screen.getByText('conversaciones')).toBeInTheDocument();
  });

  it('shows a text value as it is', () => {
    render(<BigStat stat={{ value: 'ia', label: 'el tema del año' }} size={80} />);
    expect(screen.getByText('ia')).toBeInTheDocument();
  });
});

describe('RankBars', () => {
  it('draws each bar as long as its share of the first, the first one solid', () => {
    render(
      <RankBars
        ariaLabel="Ranking"
        variant="topics"
        bars={[
          { label: 'ia', value: 100 },
          { label: 'testing', value: 50 },
          { label: 'otro', value: 25 },
        ]}
      />,
    );
    const chart = screen.getByRole('img', { name: 'Ranking' });
    const bars = within(chart)
      .getAllByText(/^\d+$/)
      .map((figure) => figure.previousElementSibling!.firstElementChild!);
    expect(bars.map(widthOf)).toEqual(['100%', '50%', '25%']);
    expect((bars[0] as HTMLElement).style.background).toBe('rgb(4, 244, 190)');
    expect((bars[1] as HTMLElement).style.background).toBe('rgba(4, 244, 190, 0.4)');
  });
});

describe('MonthBars', () => {
  const months = ['ene', 'feb', 'mar'];

  it('marks the peak with a bold figure and draws nothing for a month without data', () => {
    render(
      <MonthBars
        ariaLabel="Por mes"
        bars={[
          { label: months[0], value: 21, peak: false },
          { label: months[1], value: 0, peak: false },
          { label: months[2], value: 63, peak: true },
        ]}
      />,
    );
    const chart = screen.getByRole('img', { name: 'Por mes' });
    expect(within(chart).getByText('63')).toHaveClass('font-bold');
    expect(within(chart).getByText('21')).not.toHaveClass('font-bold');
    expect(within(chart).queryByText('0')).not.toBeInTheDocument();
    // The month without data keeps its name so the twelve columns stay in place.
    expect(within(chart).getByText('feb')).toBeInTheDocument();
  });
});

describe('WeekBars', () => {
  it('draws a bar per week, a week without commits as a dark hairline', () => {
    render(<WeekBars ariaLabel="Semanas" values={[4, 0, 2]} />);
    const bars = [...screen.getByRole('img', { name: 'Semanas' }).children] as HTMLElement[];
    expect(bars).toHaveLength(3);
    expect(bars.map((bar) => bar.style.height)).toEqual(['100%', '0%', '50%']);
    expect(bars[1].style.background).toBe('rgb(38, 38, 38)');
  });
});

describe('MonthLine', () => {
  it('draws the peak figure and the month initials', () => {
    render(
      <MonthLine
        ariaLabel="Links por mes"
        values={[1, 5, 2]}
        labels={['e', 'f', 'm']}
        peakIndex={1}
      />,
    );
    const chart = screen.getByRole('img', { name: 'Links por mes' });
    expect(within(chart).getAllByText('5').length).toBeGreaterThan(0);
    expect(within(chart).getByText('f')).toHaveClass('text-[#e5e5e5]');
  });
});

describe('Squares', () => {
  it('draws one square per color', () => {
    render(
      <Squares
        colors={['#04f4be', '#04f4be', '#262626']}
        ariaLabel="2 de cada 3"
        squareClassName="size-3"
      />,
    );
    expect(screen.getByRole('img', { name: '2 de cada 3' }).children).toHaveLength(3);
  });
});

describe('StanceBar', () => {
  it('sizes each part by its count and writes the counts under the bar', () => {
    render(
      <StanceBar
        ariaLabel="3 a favor, 1 dividido"
        parts={[
          { value: 3, color: '#04f4be', label: 'a favor' },
          { value: 1, color: '#fbbf24', label: 'dividido' },
        ]}
      />,
    );
    const bar = screen.getByRole('img', { name: '3 a favor, 1 dividido' });
    expect([...bar.children].map((part) => (part as HTMLElement).style.flex)).toEqual([
      '3 1 0px',
      '1 1 0px',
    ]);
    expect(screen.getByText('dividido', { exact: false })).toBeInTheDocument();
  });
});

describe('OpinionCard', () => {
  it('shows the heading, the name, the detail and the squares of each technology', () => {
    render(
      <OpinionCard
        card={{
          heading: 'la mejor recibida',
          name: 'Codex',
          detail: '5 a favor, 3 dividido, 0 en contra',
          rows: [{ name: 'Codex', ariaLabel: 'Codex en 2026: 8', colors: ['#04f4be', '#fbbf24'] }],
        }}
      />,
    );
    expect(screen.getByText('la mejor recibida')).toBeInTheDocument();
    expect(screen.getByText('5 a favor, 3 dividido, 0 en contra')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Codex en 2026: 8' }).children).toHaveLength(2);
  });

  it('keeps the name on one line and lets the squares go under it, or wrap, when they do not fit', () => {
    render(
      <OpinionCard
        card={{
          heading: 'las más discutidas',
          name: 'Modelos de Claude',
          detail: '24 momentos',
          rows: [
            {
              name: 'Modelos de Claude',
              ariaLabel: 'Modelos de Claude en 2026: 24',
              colors: Array.from({ length: 24 }, () => '#04f4be'),
            },
          ],
        }}
      />,
    );
    const squares = screen.getByRole('img', { name: 'Modelos de Claude en 2026: 24' });
    expect(squares.children).toHaveLength(24);
    // The row wraps as a whole: the name never breaks, the squares keep to the right.
    expect(squares.parentElement).toHaveClass('flex-wrap', 'justify-between');
    expect(squares.previousElementSibling).toHaveClass('whitespace-nowrap');
    expect(squares.previousElementSibling).toHaveTextContent('Modelos de Claude');
    // And the squares wrap among themselves rather than leave the card.
    expect(squares).toHaveClass('ml-auto', 'min-w-0', 'flex-wrap', 'justify-end');
  });
});

describe('FortuneCard', () => {
  it('quotes the consejo with its hash and author, and flags the extracted ones', () => {
    render(
      <FortuneCard
        fortune={{ hash: 'abc1234', content: 'Un consejo', author: 'Ana', auto: true }}
      />,
    );
    expect(screen.getByText('$ fortune --consejos')).toBeInTheDocument();
    expect(screen.getByText('#abc1234')).toBeInTheDocument();
    expect(screen.getByText('“Un consejo”')).toBeInTheDocument();
    expect(screen.getByText('@Ana')).toBeInTheDocument();
    expect(screen.getByText('[auto]')).toBeInTheDocument();
  });

  it('has no [auto] flag for a consejo written by hand and is not a link', () => {
    render(<FortuneCard fortune={{ hash: 'abc1234', content: 'x', author: 'Ana', auto: false }} />);
    expect(screen.queryByText('[auto]')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
