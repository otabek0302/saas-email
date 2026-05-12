/**
 * Mailbox + OAuth fixtures.
 *
 * The dev backend exposes a mock OAuth server at
 * `${API_BASE_URL}/api/_e2e/oauth-mock` that returns canned tokens. These
 * fixtures describe the scenarios we drive that server through.
 */

import { randomUUID } from 'node:crypto';

export type Provider = 'gmail' | 'microsoft' | 'imap';

export interface OAuthFixture {
  readonly provider: Provider;
  readonly outcome: 'success' | 'error' | 'cancel';
  readonly emailAddress: string;
  readonly grantedScopes: ReadonlyArray<string>;
  readonly accessTokenPreview: string;
  readonly refreshTokenPreview: string;
}

export function gmailReadOnlyFixture(
  overrides: Partial<OAuthFixture> = {},
): OAuthFixture {
  return {
    provider: 'gmail',
    outcome: 'success',
    emailAddress: `procurement-${randomUUID().slice(0, 6)}@example.com`,
    grantedScopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
    accessTokenPreview: 'ya29.test-access-token',
    refreshTokenPreview: '1//test-refresh-token',
    ...overrides,
  };
}

export function microsoftReadOnlyFixture(
  overrides: Partial<OAuthFixture> = {},
): OAuthFixture {
  return {
    provider: 'microsoft',
    outcome: 'success',
    emailAddress: `procurement-${randomUUID().slice(0, 6)}@contoso.com`,
    grantedScopes: ['Mail.Read', 'offline_access', 'User.Read'],
    accessTokenPreview: 'eyJ0.test-graph-access',
    refreshTokenPreview: '0.AAAA.test-graph-refresh',
    ...overrides,
  };
}

export function imapFixture(overrides: Partial<OAuthFixture> = {}): OAuthFixture {
  return {
    provider: 'imap',
    outcome: 'success',
    emailAddress: `supplier-${randomUUID().slice(0, 6)}@imap.test`,
    grantedScopes: ['imap:read'],
    accessTokenPreview: '(stored as KMS-wrapped app password)',
    refreshTokenPreview: '',
    ...overrides,
  };
}

export const BACKFILL_WINDOWS: ReadonlyArray<{
  days: 30 | 90 | 180;
  label: string;
}> = [
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 180, label: 'Last 180 days' },
] as const;
