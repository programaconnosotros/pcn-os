import nextJest from 'next/jest.js';

const createJestConfig = nextJest({
  // Provides next.config.mjs and .env files to the test environment
  dir: './',
});

const shared = {
  clearMocks: true,
  // next/jest can't parse JSONC comments in tsconfig.json so path aliases are
  // not auto-generated; list them here explicitly.
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@components/(.*)$': '<rootDir>/src/components/$1',
    '^@actions/(.*)$': '<rootDir>/src/actions/$1',
  },
};

/**
 * Two projects:
 * - node: `*.test.ts` — lib, schemas, server actions and route handlers, with Prisma, cookies()
 *   and headers() mocked by jest.setup.ts.
 * - dom: `*.test.tsx` — React components rendered with Testing Library in jsdom
 *   (jest.setup.dom.ts mocks the Next router and the browser APIs jsdom lacks).
 * The integration suite against Postgres runs apart with `pnpm test:db` (jest.db.config.mjs).
 */
const node = createJestConfig({
  ...shared,
  displayName: 'node',
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // Scope to src/ only — keeps the Playwright specs in tests/ out of Jest
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '\\.db\\.test\\.ts$'],
});

const dom = createJestConfig({
  ...shared,
  displayName: 'dom',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.dom.ts'],
  // Rendering in jsdom and typing with user-event is slower than plain functions, more so on a
  // busy machine; 5s made the bigger component tests flaky.
  testTimeout: 15_000,
  testMatch: ['<rootDir>/src/**/*.test.tsx'],
});

const jestConfig = async () => ({
  projects: [await node(), await dom()],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/generated/**',
    '!src/test/**',
    '!src/scripts/**',
    '!src/**/*.d.ts',
  ],
  coverageReporters: ['text-summary', 'json-summary', 'html'],
  // Each worker leaves its event loop right away when the run ends (no timers or sockets left),
  // but the process itself takes 200-400 ms more to go away: it frees a heap of 0.6-1.3 GB from
  // hundreds of test files, and all the workers do it at once. Jest's default 500 ms then fell
  // short now and then and printed "A worker process has failed to exit gracefully". A real leak
  // keeps a worker alive for good, so it's still killed and reported after this.
  workerGracefulExitTimeout: 3_000,
});

export default jestConfig;
