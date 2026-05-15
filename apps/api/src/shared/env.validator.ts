/**
 * Production env validation. Runs before NestFactory.create so a bad
 * config fails fast at boot instead of surfacing as a confusing 500
 * at first request.
 *
 * REQUIRED always:
 *   DATABASE_URL, REDIS_URL, JWT_SECRET (≥32), KMS_KEK (≥32), APP_URL
 *
 * REQUIRED conditionally (only if the matching feature is wired):
 *   GMAIL_OAUTH_CLIENT_ID / _SECRET             — when Gmail connect is used
 *   MICROSOFT_OAUTH_CLIENT_ID / _SECRET         — when M365 connect is used
 *   GROQ_API_KEY                                 — LLM_PROVIDER=groq
 *   GEMINI_API_KEY                               — LLM_PROVIDER=gemini
 *   RESEND_API_KEY                               — EMAIL_PROVIDER=resend
 *
 * In NODE_ENV=development we warn instead of throwing on conditionally-required
 * vars so the worker quickstart still boots with empty providers.
 */

const MIN_SECRET_LEN = 32;

export interface EnvIssue {
  readonly key: string;
  readonly reason: string;
}

export function collectEnvIssues(env: NodeJS.ProcessEnv = process.env): EnvIssue[] {
  const issues: EnvIssue[] = [];

  const requireValue = (key: string, minLen?: number): void => {
    const raw = (env[key] ?? '').trim();
    if (!raw) {
      issues.push({ key, reason: 'missing' });
      return;
    }
    if (minLen !== undefined && raw.length < minLen) {
      issues.push({ key, reason: `must be at least ${minLen} characters (got ${raw.length})` });
    }
  };

  // Always required
  requireValue('DATABASE_URL');
  requireValue('REDIS_URL');
  requireValue('JWT_SECRET', MIN_SECRET_LEN);
  requireValue('KMS_KEK', MIN_SECRET_LEN);
  requireValue('APP_URL');

  // Conditionally required — only in production. Dev tolerates empties.
  if (env['NODE_ENV'] === 'production') {
    const provider = (env['LLM_PROVIDER'] ?? 'stub').toLowerCase();
    if (provider === 'groq') requireValue('GROQ_API_KEY');
    if (provider === 'gemini') requireValue('GEMINI_API_KEY');

    const emailProvider = (env['EMAIL_PROVIDER'] ?? '').toLowerCase();
    if (emailProvider === 'resend') requireValue('RESEND_API_KEY');

    // OAuth pairs — only check both halves if either is set (paired feature flag).
    const gmailId = (env['GMAIL_OAUTH_CLIENT_ID'] ?? '').trim();
    const gmailSecret = (env['GMAIL_OAUTH_CLIENT_SECRET'] ?? '').trim();
    if (gmailId || gmailSecret) {
      if (!gmailId) issues.push({ key: 'GMAIL_OAUTH_CLIENT_ID', reason: 'missing (paired with GMAIL_OAUTH_CLIENT_SECRET)' });
      if (!gmailSecret) issues.push({ key: 'GMAIL_OAUTH_CLIENT_SECRET', reason: 'missing (paired with GMAIL_OAUTH_CLIENT_ID)' });
    }

    const msId = (env['MICROSOFT_OAUTH_CLIENT_ID'] ?? '').trim();
    const msSecret = (env['MICROSOFT_OAUTH_CLIENT_SECRET'] ?? '').trim();
    if (msId || msSecret) {
      if (!msId) issues.push({ key: 'MICROSOFT_OAUTH_CLIENT_ID', reason: 'missing (paired with MICROSOFT_OAUTH_CLIENT_SECRET)' });
      if (!msSecret) issues.push({ key: 'MICROSOFT_OAUTH_CLIENT_SECRET', reason: 'missing (paired with MICROSOFT_OAUTH_CLIENT_ID)' });
    }
  }

  return issues;
}

/**
 * Throws if any required env var is missing or invalid. Call before
 * NestFactory.create so the process exits with a clear message instead
 * of half-booting.
 */
export function validateEnv(env: NodeJS.ProcessEnv = process.env): void {
  const issues = collectEnvIssues(env);
  if (issues.length === 0) return;
  const lines = issues.map((i) => `  - ${i.key}: ${i.reason}`).join('\n');
  throw new Error(
    `[promptlab/api] invalid environment configuration:\n${lines}\n` +
      `Set the variables above (see apps/api/.env.example) and restart.`,
  );
}
