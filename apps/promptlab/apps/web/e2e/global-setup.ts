/**
 * Playwright global setup.
 *
 * Runs ONCE per `playwright test` invocation, before any worker spins up.
 * Responsibilities:
 *   1. Ping the API to ensure the dev stack is healthy.
 *   2. Reset the database to a known clean state via `/api/_e2e/reset`.
 *   3. Pre-warm any required identity/oauth mock state.
 *
 * Specs that need fixtures create them per-test (immutable, no shared state).
 */

import type { FullConfig } from '@playwright/test';
import { request } from '@playwright/test';

const API_BASE_URL =
  process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:4000';
const E2E_TOKEN = process.env.E2E_TEST_TOKEN ?? 'e2e-test-token-dev-only';
const HEALTH_TIMEOUT_MS = 60_000;
const HEALTH_INTERVAL_MS = 1_000;

async function waitForHealthy(): Promise<void> {
  const api = await request.newContext();
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  let lastErr: unknown = null;

  while (Date.now() < deadline) {
    try {
      const res = await api.get(`${API_BASE_URL}/health`);
      if (res.ok()) {
        await api.dispose();
        return;
      }
      lastErr = `status=${res.status()}`;
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, HEALTH_INTERVAL_MS));
  }
  await api.dispose();
  throw new Error(
    `API did not become healthy within ${HEALTH_TIMEOUT_MS}ms: ${String(lastErr)}`,
  );
}

async function resetDatabase(): Promise<void> {
  const api = await request.newContext();
  const res = await api.post(`${API_BASE_URL}/api/_e2e/reset`, {
    headers: { 'x-e2e-token': E2E_TOKEN },
  });
  await api.dispose();
  if (!res.ok()) {
    throw new Error(
      `E2E DB reset failed: status=${res.status()} body=${await res.text()}`,
    );
  }
}

export default async function globalSetup(_config: FullConfig): Promise<void> {
  // eslint-disable-next-line no-console
  console.log('[e2e] waiting for API health...');
  await waitForHealthy();
  // eslint-disable-next-line no-console
  console.log('[e2e] API healthy — resetting database...');
  await resetDatabase();
  // eslint-disable-next-line no-console
  console.log('[e2e] DB reset complete.');
}
