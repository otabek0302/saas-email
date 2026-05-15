import * as React from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Footer } from '@/features/marketing/components/Footer';
import { CookieBanner } from '@/features/marketing/components/CookieBanner';

/**
 * /terms — Terms of service (TASK-140).
 *
 * Placeholder copy flagged for legal review.
 */
export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'PromptLab terms of service.',
  alternates: { canonical: 'https://trypromptlab.com/terms' },
  robots: { index: true, follow: true },
};

const SECTIONS = [
  {
    heading: 'Acceptance',
    body:
      'By creating a PromptLab account or using the service on behalf of an organisation, you accept these terms. If you act for an organisation, you affirm you have authority to bind it.',
  },
  {
    heading: 'Service description',
    body:
      'PromptLab is a hosted email-extraction service that reads, on a read-only basis, mailboxes you connect via OAuth or app password and extracts structured data using third-party LLMs.',
  },
  {
    heading: 'Acceptable use',
    body:
      'You may not use PromptLab to process content that violates applicable law, to circumvent rate limits, to attempt to extract data from mailboxes you do not own or are not authorised to read, or to train competing models on extracted content.',
  },
  {
    heading: 'Billing',
    body:
      'Plans are billed monthly in EUR via Stripe. The 3-day trial is non-renewing. After the trial, the plan you selected billed unless you cancel. Cancellation is effective at the end of the billing period.',
  },
  {
    heading: 'Service levels',
    body:
      'Enterprise plans receive a 99.9% monthly uptime SLA with service-credit remedies. Free and Pro plans are offered as-is.',
  },
  {
    heading: 'Data ownership',
    body:
      'Your data is yours. We license a non-exclusive right to process it solely to operate the service. We do not train LLMs on your data. We honour Article 17 erasure requests within the 7-day grace window.',
  },
  {
    heading: 'Liability',
    body:
      'To the maximum extent permitted by law, our aggregate liability is limited to the fees you paid in the 12 months preceding the claim. We are not liable for indirect or consequential damages.',
  },
  {
    heading: 'Governing law',
    body:
      'These terms are governed by the laws of Ireland. Disputes are resolved in the courts of Dublin, Ireland.',
  },
  {
    heading: 'Changes',
    body:
      'We may amend these terms with 30 days notice via email. Continued use after the notice period constitutes acceptance.',
  },
];

export default async function TermsPage() {
  const t = await getTranslations('marketing');
  return (
    <>
      <main className="container mx-auto flex max-w-3xl flex-col gap-8 px-4 py-16 lg:px-8">
        <header className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /terms
          </p>
          <h1 className="text-3xl font-bold tracking-tight">{t('terms_title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('terms_subtitle')}
          </p>
          {/* TODO(i18n): SECTIONS body copy still English — legal review pending. */}
          <div className="rounded-md border border-warning/50 bg-warning/5 p-3 text-xs">
            <p className="font-medium">⚠ Pending legal review.</p>
            <p className="mt-1 text-muted-foreground">
              This page is a working draft. Final counsel-reviewed terms
              will replace this version before production launch.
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
