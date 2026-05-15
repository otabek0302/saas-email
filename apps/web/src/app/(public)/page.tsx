import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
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
  // The Hero component accepts copy via props, so we translate at this
  // boundary and pass through. Hero itself lives in features/marketing
  // and is owned by another agent — we deliberately do not edit it.
  const t = await getTranslations('marketing');
  return (
    <>
      <main className="flex min-h-screen flex-col">
        <Hero
          tagline={t('hero_title')}
          subhead={t('hero_subtitle')}
          primaryCtaLabel={t('cta_primary')}
          secondaryCtaLabel={t('cta_secondary')}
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
