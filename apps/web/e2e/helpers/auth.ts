/**
 * Login helpers used by E2E specs.
 *
 * Two strategies are exposed:
 *  - `loginViaUI` — fills the password form (covers Phase 5.5 F-pre flows).
 *  - `loginViaApiCookie` — calls a test-only endpoint to mint a session
 *    cookie. Faster and used by specs that don't exercise login itself.
 */

import type { BrowserContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';

const API_BASE_URL =
  process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:4000';
const E2E_TOKEN = process.env.E2E_TEST_TOKEN ?? 'e2e-test-token-dev-only';

export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

export async function loginViaUI(page: Page, input: LoginInput): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(input.email);
  await page.getByLabel(/password/i).fill(input.password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).toHaveURL(/\/inbox|\/dashboard|\/onboarding/);
}

export async function loginViaApiCookie(
  context: BrowserContext,
  input: { userId: string },
): Promise<void> {
  const res = await context.request.post(
    `${API_BASE_URL}/api/_e2e/sessions`,
    {
      headers: {
        'content-type': 'application/json',
        'x-e2e-token': E2E_TOKEN,
      },
      data: { userId: input.userId },
    },
  );
  if (!res.ok()) {
    throw new Error(`loginViaApiCookie failed: ${await res.text()}`);
  }
  const { sessionToken, domain } = (await res.json()) as {
    sessionToken: string;
    domain: string;
  };
  await context.addCookies([
    {
      name: 'promptlab_session',
      value: sessionToken,
      domain,
      path: '/',
      httpOnly: true,
      secure: false,
      sameSite: 'Lax',
    },
  ]);
}

export async function logout(page: Page): Promise<void> {
  await page.goto('/settings/profile');
  await page.getByRole('button', { name: /sign out|log out/i }).click();
  await expect(page).toHaveURL(/\/login/);
}
