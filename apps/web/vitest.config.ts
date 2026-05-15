import { defineConfig } from 'vitest/config';

/**
 * Vitest configuration for unit tests in apps/web.
 *
 * The `e2e/` folder contains Playwright specs that must NOT be picked up by
 * Vitest — they are run by `playwright test` via the `test:e2e` script.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
