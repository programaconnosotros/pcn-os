import { render } from '@testing-library/react';
import { matchRanges } from '@/lib/search-highlight';
import { Highlight, SearchHighlight } from './search-highlight';

const marks = (container: HTMLElement) =>
  [...container.querySelectorAll('mark.search-hit')].map((mark) => mark.textContent);

describe('matchRanges', () => {
  it('finds every word of the query, ignoring accents and case', () => {
    expect(matchRanges('Programación en React y react native', 'programacion REACT')).toEqual([
      [0, 12],
      [16, 21],
      [24, 29],
    ]);
  });

  it('merges overlapping matches', () => {
    expect(matchRanges('typescript', 'type script pes')).toEqual([[0, 10]]);
  });

  it('matches nothing for an empty query or text', () => {
    expect(matchRanges('React', '   ')).toEqual([]);
    expect(matchRanges('', 'react')).toEqual([]);
  });
});

describe('Highlight', () => {
  it('marks the matches with the original text and keeps the rest', () => {
    const { container } = render(<Highlight text="Diseñadora UX en Córdoba" query="cordoba ux" />);
    expect(container.textContent).toBe('Diseñadora UX en Córdoba');
    expect(marks(container)).toEqual(['UX', 'Córdoba']);
  });

  it('takes the query from the nearest SearchHighlight', () => {
    const { container } = render(
      <SearchHighlight query="node">
        <p>
          <Highlight text="Backend con Node.js" />
        </p>
      </SearchHighlight>,
    );
    expect(marks(container)).toEqual(['Node']);
  });

  it('renders plain text without a search and nothing for missing text', () => {
    const { container } = render(
      <>
        <Highlight text="React" />
        <Highlight text={null} query="react" />
      </>,
    );
    expect(container.innerHTML).toBe('React');
  });
});
