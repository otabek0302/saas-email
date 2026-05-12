/**
 * Prisma seed — dev-only seed data.
 *
 *  1× SUPER_ADMIN user (dev convenience; never in prod)
 *  Feature-flag catalog with sensible defaults
 *
 * Run: `pnpm --filter @promptlab/api prisma:seed`
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    // eslint-disable-next-line no-console
    console.warn('[seed] skipped in production');
    return;
  }

  // ─── SUPER_ADMIN ────────────────────────────────────────────
  await prisma.user.upsert({
    where: { email: 'admin@trypromptlab.local' },
    create: {
      email: 'admin@trypromptlab.local',
      // Argon2id hash of "dev-only-password" — replace before merging
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$DEV$DEV',
      role: 'SUPER_ADMIN',
      status: 'active',
      emailVerifiedAt: new Date(),
      language: 'en',
    },
    update: { role: 'SUPER_ADMIN' },
  });

  // ─── Feature flags catalog ─────────────────────────────────
  const flags: Array<{ key: string; defaultEnabled: boolean; description: string }> = [
    {
      key: 'llm.use-claude-haiku',
      defaultEnabled: false,
      description: 'Route AI extraction to Anthropic Claude Haiku 4.5 instead of OpenAI gpt-4o-mini.',
    },
    {
      key: 'ui.dark-mode-default',
      defaultEnabled: false,
      description: 'Set dark mode as the default theme for new users.',
    },
    {
      key: 'extraction.body-capture-required',
      defaultEnabled: false,
      description: 'Force email body capture even when no rule explicitly requests it.',
    },
    {
      key: 'billing.stripe-tax',
      defaultEnabled: false,
      description: 'Enable Stripe Tax (auto VAT/sales tax collection).',
    },
    {
      key: 'admin.compliance-investigation',
      defaultEnabled: false,
      description: 'Grant ADMIN read access to extracted record fields for a documented compliance case.',
    },
  ];

  for (const f of flags) {
    await prisma.featureFlag.upsert({
      where: { key: f.key },
      create: f,
      update: { description: f.description },
    });
  }

  // eslint-disable-next-line no-console
  console.log('[seed] complete: 1 SUPER_ADMIN + 5 feature flags');
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error('[seed] failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
