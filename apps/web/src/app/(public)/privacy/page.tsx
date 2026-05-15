import * as React from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Footer } from '@/features/marketing/components/Footer';
import { CookieBanner } from '@/features/marketing/components/CookieBanner';

/**
 * /privacy — Privacy policy (TASK-140).
 *
 * Placeholder copy flagged for legal review (clearly marked in the
 * "Status" header). Replace with notarized policy before production
 * launch. Backed by SCOPE.md §5 GDPR commitments.
 */
export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'PromptLab privacy policy — GDPR-aligned data handling, retention, and your rights.',
  alternates: { canonical: 'https://trypromptlab.com/privacy' },
  robots: { index: true, follow: true },
};

const SECTIONS = [
  {
    heading: 'Data we process',
    body:
      'When you connect a mailbox, PromptLab reads inbound messages that match your configured filters. We store envelope-encrypted copies of the raw message and an extracted structured record. We never read messages outside your filters.',
  },
  {
    heading: 'Legal basis',
    body:
      'We process this data on the basis of (a) your contract with us and (b) legitimate interest in operating the service. For analytics cookies we rely on consent (you can reject in the cookie banner).',
  },
  {
    heading: 'Retention',
    body:
      'Raw email bodies are kept while your subscription is active and for 30 days after cancellation. Structured records are kept for as long as you keep them. Audit log entries are kept for 7 years (SOC 2 / GDPR Article 30 requirement).',
  },
  {
    heading: 'Your rights',
    body:
      'Article 15 (access), 16 (rectification), 17 (erasure), 20 (portability), 21 (object). Erasure starts a 7-day grace period during which you can restore by signing back in. Portability is fulfilled by the /audit CSV export.',
  },
  {
    heading: 'Sub-processors',
    body:
      'AWS (eu-central-1 infra), Google Gemini (LLM inference, zero-retention agreements in place), Stripe (billing). Full list at trypromptlab.com/subprocessors.',
  },
  {
    heading: 'International transfers',
    body:
      'Default data residency is the EU. LLM inference may transit US-based vendors under EU-approved SCCs with zero-retention contractual riders.',
  },
  {
    heading: 'Contact',
    body:
      'Data protection: dpo@trypromptlab.com · Security: security@trypromptlab.com · General: hello@trypromptlab.com',
  },
];

export default async function PrivacyPage() {
  const t = await getTranslations('marketing');
  return (
    <>
      <main className="container mx-auto flex max-w-3xl flex-col gap-8 px-4 py-16 lg:px-8">
        <header className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /privacy
          </p>
          <h1 className="text-3xl font-bold tracking-tight">{t('privacy_title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('privacy_subtitle')}
          </p>
          {/* TODO(i18n): SECTIONS body copy still English — legal review pending. */}
          <div className="rounded-md border border-warning/50 bg-warning/5 p-3 text-xs">
            <p className="font-medium">⚠ Pending legal review.</p>
            <p className="mt-1 text-muted-foreground">
              This page is a working draft for the engineering team. It is
              not legal advice. Counsel-reviewed copy will replace this
              version before production launch.
            </p>
          </div>
        </header>

        <article className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          {SECTIONS.map((section) => (
            <section key={section.heading} className="space-y-1.5">
              <h2 className="text-base font-semibold text-foreground">
                {section.heading}
              </h2>
              <p>{section.body}</p>
            </section>
          ))}
        </article>
      </main>
      <Footer />
      <CookieBanner />
    </>
  );
}
