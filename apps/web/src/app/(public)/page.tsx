import type { Metadata } from 'next';
import { Hero } from '@/features/marketing/components/Hero';
import { SocialProof } from '@/features/marketing/components/SocialProof';
import { ValueProps } from '@/features/marketing/components/ValueProps';
import { SecuritySection } from '@/features/marketing/components/SecuritySection';
import { CtaClose } from '@/features/marketing/components/CtaClose';
import { Footer } from '@/features/marketing/components/Footer';
import { CookieBanner } from '@/features/marketing/components/CookieBanner';

export const metadata: Metadata = {
  title: 'PromptLab — AI-parsed supplier emails, ready to ship.',
  description:
    'Connect Gmail, Microsoft 365, or IMAP. PromptLab reads supplier emails only and uses AI to extract POs, RFQs, invoices with confidence scoring you can audit.',
};

export default async function LandingPage() {
  return (
    <>
      <main className="flex min-h-screen flex-col">
        <Hero
          tagline="AI-parsed supplier emails, ready to ship."
          subhead="Connect Gmail, Microsoft 365, or IMAP. PromptLab reads only — never sends. AI extracts POs, RFQs, invoices with per-field confidence you can audit."
          primaryCtaLabel="Start free trial"
          secondaryCtaLabel="See pricing"
        />
        <SocialProof />
        <ValueProps />
        <SecuritySection />
        <CtaClose />
        <Footer />
      </main>
      <CookieBanner />
    </>
  );
}
