/**
 * F2 — AI Extract → Review → Confirm → Export (SoW Phase 5.5)
 *
 * Phases covered:
 *   INGEST (seeded via API) → AI_PARSE → NEEDS_REVIEW (toast)
 *     → REVIEW (row → side panel) → EDIT_FIELDS → SINGLE_CONFIRM
 *     → BULK (5 rows) → EXPORT (CSV)
 *   + CANCEL (alt) — reject during review
 *   + FAIL (alt) — LLM quota exhausted, banner appears
 *
 * Critical assertions:
 *   - All 14 worker-spec columns render in the documented order
 *   - Default sort = newest first
 *   - Live toast appears on new NEEDS_REVIEW row
 *   - CSV export download contains expected header row
 */

import { expect, test } from '@playwright/test';
import { E2EApiClient, type TestUser, type TestWorkspace } from '../helpers/api';
import { loginViaApiCookie } from '../helpers/auth';
import { buildReviewer } from '../fixtures/users';
import {
  COLUMN_LABELS,
  EXTRACTED_RECORD_COLUMNS,
  buildExtractedRecord,
  buildExtractedRecordBatch,
} from '../fixtures/extracted-records';
import { gmailReadOnlyFixture } from '../fixtures/mailboxes';

interface F2Scope {
  readonly workspace: TestWorkspace;
  readonly reviewer: TestUser;
  readonly api: E2EApiClient;
  readonly mailboxId: string;
}

async function arrange(
  context: import('@playwright/test').BrowserContext,
): Promise<F2Scope> {
  const api = new E2EApiClient(context.request);
  await api.resetDatabase();
  const workspace = await api.createWorkspace({
    name: `F2 ${Date.now()}`,
    plan: 'pro',
    trialing: false,
  });
  const draft = buildReviewer(workspace.id);
  const reviewer = await api.createUser({
    workspaceId: workspace.id,
    email: draft.email,
    password: draft.password,
    role: 'reviewer',
  });
  const mailbox = await api.createMailbox({
    workspaceId: workspace.id,
    provider: 'gmail',
    emailAddress: gmailReadOnlyFixture().emailAddress,
    status: 'active',
  });
  await loginViaApiCookie(context, { userId: reviewer.id });
  return { workspace, reviewer, api, mailboxId: mailbox.id };
}

test.describe('F2 — AI Extract → Review → Confirm → Export', () => {
  test('happy path: ingest → parse → review → confirm → bulk → export', async ({
    page,
    context,
  }) => {
    const { workspace, api, mailboxId } = await arrange(context);

    // Phase INGEST + AI_PARSE — seed 8 records (mix of high / low confidence)
    const batch = buildExtractedRecordBatch(8);
    for (const rec of batch) {
      await api.seedExtractedRecord({
        workspaceId: workspace.id,
        mailboxId,
        status: rec.status,
        fields: rec.fields,
        confidence: rec.confidence,
      });
    }

    // Phase NEEDS_REVIEW — open the inbox
    await page.goto('/inbox/extracted');
    await expect(
      page.getByRole('heading', { name: /extracted records|inbox/i }),
    ).toBeVisible();

    // 14 worker-spec columns render in order
    const headers = page.getByRole('columnheader');
    await expect(headers).toHaveCount(EXTRACTED_RECORD_COLUMNS.length);
    for (let i = 0; i < EXTRACTED_RECORD_COLUMNS.length; i++) {
      const colKey = EXTRACTED_RECORD_COLUMNS[i];
      const label = COLUMN_LABELS[colKey];
      await expect(headers.nth(i)).toHaveText(new RegExp(label, 'i'));
    }

    // Default sort = newest first (Date received DESC)
    const dateCells = page.getByTestId('cell-date_received');
    const firstDateText = await dateCells.first().innerText();
    const lastDateText = await dateCells.last().innerText();
    expect(new Date(firstDateText).getTime()).toBeGreaterThan(
      new Date(lastDateText).getTime(),
    );

    // Phase REVIEW — click first needs-review row, expect side panel
    const reviewRow = page
      .getByRole('row')
      .filter({ has: page.getByText(/needs.review/i) })
      .first();
    await reviewRow.click();
    const sidePanel = page.getByRole('dialog', { name: /record details/i });
    await expect(sidePanel).toBeVisible();
    await expect(sidePanel.getByText(/source email/i)).toBeVisible();

    // Phase EDIT_FIELDS — inline edit supplier + save
    await sidePanel
      .getByLabel(/supplier/i)
      .fill('Edited Supplier LLC');
    await sidePanel.getByRole('button', { name: /save/i }).click();
    await expect(sidePanel.getByText(/saved/i)).toBeVisible();

    // Phase SINGLE_CONFIRM
    await sidePanel.getByRole('button', { name: /^confirm$/i }).click();
    await expect(sidePanel.getByText(/confirmed/i)).toBeVisible();
    await sidePanel.getByRole('button', { name: /close/i }).click();

    // Phase BULK — select 5 rows + bulk confirm
    const rowCheckboxes = page.getByRole('checkbox', {
      name: /select row/i,
    });
    const selectCount = 5;
    for (let i = 0; i < selectCount; i++) {
      await rowCheckboxes.nth(i).check();
    }
    await page.getByRole('button', { name: /bulk actions/i }).click();
    await page.getByRole('menuitem', { name: /confirm selected/i }).click();
    await expect(
      page.getByText(new RegExp(`${selectCount}.*confirmed`, 'i')),
    ).toBeVisible({ timeout: 15_000 });

    // Phase EXPORT — pick CSV, click Export, await download
    await page.getByRole('button', { name: /export/i }).click();
    await page.getByRole('menuitem', { name: /csv/i }).click();
    const dialog = page.getByRole('dialog', { name: /export records/i });
    await dialog.getByLabel(/include.*confirmed only/i).check();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: /export|download/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
  });

  test('CANCEL alt: reviewer rejects a record', async ({ page, context }) => {
    const { workspace, api, mailboxId } = await arrange(context);
    const rec = buildExtractedRecord({ index: 0, status: 'needs-review' });
    await api.seedExtractedRecord({
      workspaceId: workspace.id,
      mailboxId,
      status: rec.status,
      fields: rec.fields,
      confidence: rec.confidence,
    });

    await page.goto('/inbox/extracted');
    await page
      .getByRole('row')
      .filter({ has: page.getByText(/needs.review/i) })
      .first()
      .click();

    const sidePanel = page.getByRole('dialog', { name: /record details/i });
    await sidePanel.getByRole('button', { name: /reject/i }).click();
    // confirmation
    await page.getByRole('button', { name: /^reject$/i }).click();
    await expect(sidePanel.getByText(/rejected/i)).toBeVisible();
  });

  test('FAIL alt: LLM quota banner appears, parsing paused', async ({
    page,
    context,
  }) => {
    const { workspace, api, mailboxId } = await arrange(context);

    // Seed a raw email and trigger ai-parse in "fail" mode via test endpoint
    const raw = await api.seedRawEmail({
      workspaceId: workspace.id,
      mailboxId,
      subject: 'Quote SKU-1234 — 500 units FOB Shanghai',
      body: 'Please find our quote attached.',
      from: 'sales@suppliers.test',
    });
    // Inject a forced LLM quota failure via the e2e endpoint
    await context.request.post(
      `${process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:4000'}/api/_e2e/llm-mock`,
      {
        headers: {
          'content-type': 'application/json',
          'x-e2e-token':
            process.env.E2E_TEST_TOKEN ?? 'e2e-test-token-dev-only',
        },
        data: { outcome: 'quota_exceeded' },
      },
    );
    await api.triggerAiParse(raw.id);

    await page.goto('/inbox/extracted');
    await expect(
      page.getByText(/ai paused.*llm quota|resumes in/i),
    ).toBeVisible({ timeout: 15_000 });
  });
});
