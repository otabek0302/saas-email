import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Mail, MessageSquare, Clock, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Footer } from '@/features/marketing/components/Footer';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Talk to the PromptLab team. Sales, support, partnerships, and security disclosures.',
  alternates: { canonical: 'https://trypromptlab.com/contact' },
};

const CHANNELS = [
  {
    icon: Mail,
    title: 'Sales',
    body: 'For Enterprise plans, custom pricing, or volume discounts.',
    href: 'mailto:sales@trypromptlab.com',
    cta: 'sales@trypromptlab.com',
  },
  {
    icon: MessageSquare,
    title: 'Support',
    body: 'Existing customer? We respond within one business day.',
    href: 'mailto:support@trypromptlab.com',
    cta: 'support@trypromptlab.com',
  },
  {
    icon: Clock,
    title: 'Security disclosure',
    body: 'Report a vulnerability — PGP key on the security page.',
    href: 'mailto:security@trypromptlab.com',
    cta: 'security@trypromptlab.com',
  },
];

export default async function ContactPage() {
  const t = await getTranslations('marketing');
  const tNav = await getTranslations('nav');
  return (
    <>
      <main className="flex min-h-[calc(100vh-3.5rem)] flex-col">
        <section className="relative flex flex-1 items-center overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_-10%,hsl(var(--primary)/0.12),transparent_60%)]"
          />
          <div className="container mx-auto max-w-5xl px-4 py-16">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <Badge variant="outline" className="mb-3 font-normal">
                {tNav('contact')}
              </Badge>
              <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
                {t('contact_title')}
              </h1>
              <p className="mt-3 text-balance text-sm text-muted-foreground sm:text-base">
                {t('contact_subtitle')}
              </p>
            </div>
            {/* TODO(i18n): CHANNELS cards body copy + address still English. */}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {CHANNELS.map(({ icon: Icon, title, body, href, cta }) => (
                <Link
                  key={title}
                  href={href}
                  className="group flex flex-col gap-3 rounded-lg border bg-card p-6 transition-colors hover:border-primary/40"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-semibold tracking-tight">{title}</h2>
                  <p className="text-sm text-muted-foreground">{body}</p>
                  <span className="mt-auto font-mono text-xs text-primary group-hover:underline">
                    {cta}
                  </span>
                </Link>
              ))}
            </div>

            <div className="mx-auto mt-12 flex max-w-2xl flex-col items-center gap-4 rounded-lg border bg-muted/30 px-6 py-8 text-center">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                <MapPin className="h-4 w-4" />
              </span>
              <p className="text-sm text-foreground">
                PromptLab Labs Ltd.
              </p>
              <p className="text-sm text-muted-foreground">
                Frankfurt am Main, Germany · eu-central-1 data residency
              </p>
              <Button asChild variant="outline" size="sm" className="mt-2">
                <Link href="/sign-up">Or start the 3-day free trial</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
