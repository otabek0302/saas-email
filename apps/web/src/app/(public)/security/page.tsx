import * as React from 'react';
import type { Metadata } from 'next';
import { SecuritySection } from '@/features/marketing/components/SecuritySection';
import { ComplianceBadges } from '@/features/marketing/components/ComplianceBadges';
import { Footer } from '@/features/marketing/components/Footer';
import { CookieBanner } from '@/features/marketing/components/CookieBanner';

/**
 * /security — Read-only contract, encryption diagram, GDPR + SOC 2 status
 * (TASK-140).
 */
export const metadata: Metadata = {
  title: 'Security & compliance',
  description:
    'PromptLab is read-only by contract. Envelope-encrypted bodies, EU-resident data, GDPR-aligned, SOC 2 in flight.',
  alternates: { canonical: 'https://trypromptlab.com/security' },
  openGraph: {
    title: 'Security & compliance · PromptLab',
    description: 'Read-only by contract. KMS-encrypted. EU-resident.',
    url: 'https://trypromptlab.com/security',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Security & compliance · PromptLab',
    description: 'Read-only by contract. KMS-encrypted. EU-resident.',
  },
};

const ORG_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'PromptLab',
  url: 'https://trypromptlab.com',
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'security',
    email: 'security@trypromptlab.com',
  },
};

export default async function SecurityPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSONLD) }}
      />
      <main className="container mx-auto flex max-w-5xl flex-col gap-12 px-4 py-16 lg:px-8">
        <header className="space-y-2 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /security
          </p>
          <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Read-only by contract. Encrypted by default.
          </h1>
          <p className="mx-auto max-w-3xl text-balance text-sm text-muted-foreground sm:text-base">
            PromptLab is built to never write to your mailbox. The most common email-AI failure mode (an agent that "helpfully" sends a reply) is structurally impossible here — we don't even request the OAuth scopes that would allow it.
          </p>
        </header>
        {/* TODO(i18n): SecuritySection body + Responsible disclosure section still English. */}

        <ComplianceBadges />

        <SecuritySection />

        <section className="rounded-lg border bg-card p-6 text-sm">
          <h2 className="text-base font-semibold">Responsible disclosure</h2>
          <p className="mt-2 text-muted-foreground">
            Found a vulnerability? Email{' '}
            <a
              href="mailto:security@trypromptlab.com"
              className="font-mono text-primary underline-offset-4 hover:underline"
            >
              security@trypromptlab.com
            </a>{' '}
            with the bug, repro, and your PGP key. We'll respond within 2
            business days and credit you in the public security log.
          </p>
        </section>
      </main>
      <Footer />
      <CookieBanner />
    </>
  );
}
