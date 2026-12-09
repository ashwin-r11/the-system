import { defineConfig } from 'vitest/config';

// Unit tests live next to the code in src/; tests/e2e is Playwright's.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
