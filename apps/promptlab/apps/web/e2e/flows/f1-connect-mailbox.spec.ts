/**
 * F1 — Connect Mailbox & Backfill (SoW Phase 5.5)
 *
 * Phases covered:
 *   SELECT_PROVIDER → AUTHORIZE → SCOPE_REVIEW → BACKFILL_WINDOW
 *     → TOKEN_STORE → INITIAL_BACKFILL → READY
 *   + ERROR (alt) — OAuth callback returns error
 *   + REVOKE (alt) — external token revocation reflected on next sync
 *
 * Critical assertions:
 *   - "Connected as <email>" copy on success
 *   - Trial extends 3 → 7 days on first connect (one-time per workspace)
 *   - 30 / 90 / 180 day backfill window picker present
 */

import { expect, test } from '@playwright/test';
import { E2EApiClient, type TestUser, type TestWorkspace } from '../helpers/api';
import { loginViaApiCookie } from '../helpers/auth';
import { buildOwner } from '../fixtures/users';
import {
  BACKFILL_WINDOWS,
  gmailReadOnlyFixture,
} from '../fixtures/mailboxes';

interface F1Scope {
  readonly workspace: TestWorkspace;
  readonly owner: TestUser;
  readonly api: E2EApiClient;
}

async function arrange(
  context: import('@playwright/test').BrowserContext,
  trialing = true,
): Promise<F1Scope> {
  const api = new E2EApiClient(context.request);
  await api.resetDatabase();
  const workspace = await api.createWorkspace({
    name: `F1 ${Date.now()}`,
    plan: 'free',
    trialing,
  });
  const draft = buildOwner(workspace.id);
  const owner = await api.createUser({
    workspaceId: workspace.id,
    email: draft.email,
    password: draft.password,
    role: 'owner',
    twoFactorEnabled: draft.twoFactorEnabled,
  });
  await loginViaApiCookie(context, { userId: owner.id });
  return { workspace, owner, api };
}

test.describe('F1 — Connect Mailbox & Backfill', () => {
  test('happy path: Gmail OAuth + 90-day backfill extends trial 3→7d', async ({
    page,
    context,
  }) => {
    const { workspace, api } = await arrange(context, true);

    // Pre-condition: trialing workspace with 3 days remaining, ext not used
    expect(workspace.trialStatus).toBe('trialing');
    expect(workspace.trialExtensionUsed).toBe(false);

    const oauthFx = gmailReadOnlyFixture();
    await api.setOAuthMockResponse({
      provider: 'gmail',
      outcome: 'success',
      emailAddress: oauthFx.emailAddress,
    });

    // Phase: SELECT_PROVIDER
    await page.goto('/settings/integrations/email');
    await expect(
      page.getByRole('heading', { name: /connect.*mailbox/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /gmail/i }).click();

    // Phase: AUTHORIZE — mock OAuth completes and redirects back
    await page.waitForURL(/\/settings\/integrations\/email\/oauth\/callback/);

    // Phase: SCOPE_REVIEW
    await expect(
      page.getByText(/read.only access|read your gmail messages/i),
    ).toBeVisible();
    await page.getByRole('button', { name: /confirm|approve/i }).click();

    // Phase: BACKFILL_WINDOW — 3 picker options
    const picker = page.getByRole('radiogroup', { name: /backfill window/i });
    await expect(picker).toBeVisible();
    for (const w of BACKFILL_WINDOWS) {
      await expect(picker.getByText(w.label)).toBeVisible();
    }
    await page.getByRole('radio', { name: /last 90 days/i }).check();
    await page.getByRole('button', { name: /start backfill|continue/i }).click();

    // Phase: TOKEN_STORE + INITIAL_BACKFILL — progress indicator
    await expect(
      page.getByText(/encrypting credentials|securing token/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole('progressbar', { name: /backfill progress/i }),
    ).toBeVisible();

    // Phase: READY
    await expect(
      page.getByText(`Connected as ${oauthFx.emailAddress}`),
    ).toBeVisible({ timeout: 30_000 });

    // Trial extension assertion: 3 → 7 days on first connect
    const after = await api.getWorkspace(workspace.id);
    expect(after.trialExtensionUsed).toBe(true);
    expect(after.trialDaysRemaining).toBeGreaterThanOrEqual(7);
  });

  test('ERROR alt: OAuth callback failure shows retry, leaves no partial creds', async ({
    page,
    context,
  }) => {
    const { api } = await arrange(context, true);

    await api.setOAuthMockResponse({
      provider: 'gmail',
      outcome: 'error',
    });

    await page.goto('/settings/integrations/email');
    await page.getByRole('button', { name: /gmail/i }).click();
    await page.waitForURL(/\/settings\/integrations\/email\/oauth\/callback/);

    // Error surface
    await expect(
      page.getByText(/authorization failed|could not connect/i),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /retry|try again/i }),
    ).toBeVisible();

    // No partial connection appears in the mailbox list
    await page.goto('/settings/integrations/email');
    await expect(page.getByText(/no mailboxes connected/i)).toBeVisible();
  });

  test('REVOKE alt: externally revoked token surfaces as revoked status', async ({
    page,
    context,
  }) => {
    const { workspace, api } = await arrange(context, false);

    // Pre-seed a connected mailbox so we can revoke it
    const mailbox = await api.createMailbox({
      workspaceId: workspace.id,
      provider: 'gmail',
      emailAddress: 'pre-connected@example.com',
      status: 'active',
    });
    expect(mailbox.id).toBeTruthy();

    // Simulate external revoke (Google account → revoke)
    await api.setOAuthMockResponse({
      provider: 'gmail',
      outcome: 'cancel',
      emailAddress: 'pre-connected@example.com',
    });

    // Trigger a manual sync — system should detect revoked token
    await page.goto('/settings/integrations/email');
    await page
      .getByRole('row', { name: /pre-connected@example.com/i })
      .getByRole('button', { name: /sync|refresh/i })
      .click();

    await expect(
      page.getByRole('row', { name: /pre-connected@example.com/i }).getByText(
        /revoked|reconnect required/i,
      ),
    ).toBeVisible({ timeout: 20_000 });
  });
});
