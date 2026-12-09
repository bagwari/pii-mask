import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'], // builds dist/ (the CLI tests run dist/cli.js)
    coverage: {
      include: ['src/**'],
      exclude: ['src/cli.ts'], // exercised through a child process in test/stream.test.ts
      reporter: ['text', 'html', 'json-summary'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 85 },
    },
  },
});
