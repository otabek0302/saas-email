import * as React from 'react';
import type { Metadata } from 'next';
import { Hero } from '@/features/marketing/components/Hero';
import { ValueProps } from '@/features/marketing/components/ValueProps';
import { FeatureGrid } from '@/features/marketing/components/FeatureGrid';
import { SocialProof } from '@/features/marketing/components/SocialProof';
import { Footer } from '@/features/marketing/components/Footer';
import { CookieBanner } from '@/features/marketing/components/CookieBanner';

/**
 * /features — Public marketing features page (TR-SCR-?, TASK-140).
 *
 * SEO + social cards: explicit Open Graph + Twitter Card meta + JSON-LD.
 */
export const metadata: Metadata = {
  title: 'Features',
  description:
    'PromptLab connects to Gmail, Microsoft 365, and IMAP, then uses AI to extract POs, RFQs, and invoices with confidence scoring you can audit.',
  alternates: { canonical: 'https://trypromptlab.com/features' },
  openGraph: {
    title: 'Features · PromptLab',
    description: 'AI-parsed supplier emails, ready to ship.',
    url: 'https://trypromptlab.com/features',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Features · PromptLab',
    description: 'AI-parsed supplier emails, ready to ship.',
  },
};

const PRODUCT_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: 'PromptLab',
  description: 'AI email extraction platform for procurement teams.',
  brand: { '@type': 'Brand', name: 'PromptLab' },
  offers: { '@type': 'AggregateOffer', priceCurrency: 'EUR', lowPrice: 0 },
};

const FAQ_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Does PromptLab send email on my behalf?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. PromptLab requests read-only scopes only. Sending is technically blocked at the OAuth scope level.',
      },
    },
    {
      '@type': 'Question',
      name: 'What formats can I export to?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'CSV and XLSX. Pre-signed download links expire after 24 hours.',
      },
    },
  ],
};

export default async function FeaturesPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(PRODUCT_JSONLD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSONLD) }}
      />
      <Hero
        tagline="Every supplier email, structured in seconds."
        subhead="Sign in with your existing mailbox. PromptLab streams new messages, extracts typed fields with confidence scoring, and routes the uncertain ones to a reviewer."
        primaryCtaLabel="Start free trial"
        secondaryCtaLabel="See pricing"
      />
      {/* TODO(i18n): deep body copy in ValueProps / FeatureGrid still English. */}
      <ValueProps />
      <FeatureGrid />
      <SocialProof />
      <Footer />
      <CookieBanner />
    </>
  );
}
