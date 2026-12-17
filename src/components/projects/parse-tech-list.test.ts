import { mergeTechTags, parseTechList } from './parse-tech-list';

const parse = parseTechList;

describe('parseTechList', () => {
  it('splits on commas, semicolons, pipes, newlines and tabs', () => {
    expect(parse('Next, React, Vite')).toEqual(['Next', 'React', 'Vite']);
    expect(parse('Go;Rust|Zig\nElixir\tGleam')).toEqual(['Go', 'Rust', 'Zig', 'Elixir', 'Gleam']);
    expect(parse('A, B')).toEqual(['A', 'B']);
  });

  it('keeps internal spaces when the text has a separator', () => {
    expect(parse('Ruby on Rails, Go')).toEqual(['Ruby on Rails', 'Go']);
  });

  it('splits on spaces when the text has no separator', () => {
    expect(parse('React Vite  Next')).toEqual(['React', 'Vite', 'Next']);
  });

  it('trims, drops empties and dedupes case-insensitively keeping the first spelling', () => {
    expect(parse(' React ,, react, REACT ,Vue, ')).toEqual(['React', 'Vue']);
    expect(parse('   ')).toEqual([]);
  });

  it('strips a leading # or bullet', () => {
    expect(parse('- Next\n• React\n* Vite\n#TypeScript')).toEqual([
      'Next',
      'React',
      'Vite',
      'TypeScript',
    ]);
    expect(parse('C#, F#')).toEqual(['C#', 'F#']);
  });
});

describe('mergeTechTags', () => {
  it('appends new tags, skipping existing ones (case-insensitive) but keeping too-long ones', () => {
    const long = 'x'.repeat(51);
    expect(mergeTechTags(['React'], ['react', 'Vite', long])).toEqual(['React', 'Vite', long]);
  });
});
