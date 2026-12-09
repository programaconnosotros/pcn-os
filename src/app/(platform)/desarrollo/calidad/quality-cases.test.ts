import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { qualityAreas } from './quality-areas';
import { automatedSuites, manualCases, runCommand, testCases } from './quality-cases';

const testFilesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return testFilesUnder(path);
    return /\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

/** The arguments a shell takes `command` as, one by one. */
const argumentsOf = (command: string) =>
  execFileSync('sh', ['-c', `for argument in ${command}; do printf '%s\\0' "$argument"; done`], {
    encoding: 'utf8',
  })
    .split('\0')
    .slice(0, -1);

describe('runCommand', () => {
  /** [what the title has, the title in the catalog, the argument -g and -t get] */
  const titles = [
    ['double quotes', 'the menu › says "falló" in red', 'the menu says "falló" in red'],
    ['a single quote', "the menu › doesn't close", "the menu doesn't close"],
    ['both, a dollar and a backtick', `it's "$HOME" and \`pwd\``, `it's "\\$HOME" and \`pwd\``],
    [
      'parentheses, brackets and signs',
      'createComment › fails on an advice (foreign key) [a+b?] a|b',
      'createComment fails on an advice \\(foreign key\\) \\[a\\+b\\?\\] a\\|b',
    ],
  ];

  /** The title as Jest and Playwright see it: those of the describe and the test, with spaces. */
  const seen = (title: string) => title.replaceAll(' › ', ' ');

  it.each(titles)(
    'gives the title of an e2e test with %s to -g as a single argument, with spaces in place of the separator and escaped, so as a regular expression it matches the title Playwright sees',
    (_name, title, argument) => {
      const command = runCommand({ file: 'tests/e2e/wrapped.spec.ts', layer: 'e2e' }, title);
      expect(argumentsOf(command)).toEqual([
        'pnpm',
        'test:e2e',
        'tests/e2e/wrapped.spec.ts',
        '-g',
        argument,
      ]);
      expect(new RegExp(argumentsOf(command)[4]).test(seen(title))).toBe(true);
    },
  );

  it.each(titles)(
    'gives the title of a Jest test with %s to -t as a single argument, with spaces in place of the separator and escaped, so as a regular expression it matches the title Jest sees, and the file escaped the same way with no -- before it',
    (_name, title, argument) => {
      const file = 'src/app/(platform)/desarrollo/calidad/quality-cases.test.ts';
      const given = argumentsOf(runCommand({ file, layer: 'component' }, title));
      expect(given).toEqual([
        'pnpm',
        'test',
        'src/app/\\(platform\\)/desarrollo/calidad/quality-cases\\.test\\.ts',
        '-t',
        argument,
      ]);
      expect(new RegExp(given[2]).test(file)).toBe(true);
      expect(new RegExp(given[4]).test(seen(title))).toBe(true);
      expect(argumentsOf(runCommand({ file, layer: 'integration' }, title))[1]).toBe('test:db');
    },
  );
});

describe('test case repository', () => {
  it('gives every case a unique id', () => {
    const ids = testCases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lists every Jest test file in the repo (run pnpm qa:cases if this fails)', () => {
    const listed = new Set(automatedSuites.map((suite) => suite.file));
    const missing = testFilesUnder('src').filter((file) => !listed.has(file));
    expect(missing).toEqual([]);
  });

  // `it.each` with `%s` on an Error puts its stack (a local path, line breaks) in the name, so
  // the name changes per machine and its run command can't find the test. Use `%p` or a label.
  it('keeps every automated case name on one line', () => {
    const multiline = automatedSuites
      .flatMap((suite) => suite.tests.map(([, name]) => name))
      .filter((name) => name.includes('\n'));
    expect(multiline).toEqual([]);
  });

  it('only points at test files that exist', () => {
    const gone = automatedSuites.map((s) => s.file).filter((file) => !existsSync(file));
    expect(gone).toEqual([]);
  });

  it('writes every manual case with steps and an expected result', () => {
    for (const c of manualCases) {
      expect(c.steps.length).toBeGreaterThan(0);
      expect(c.expected.length).toBeGreaterThan(10);
    }
  });

  it('has manual cases for every area of the site', () => {
    const covered = new Set(manualCases.map((c) => c.area));
    expect(qualityAreas.filter((a) => !covered.has(a.id)).map((a) => a.id)).toEqual([]);
  });
});
