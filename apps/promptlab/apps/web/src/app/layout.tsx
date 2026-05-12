import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import '../styles/globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'PromptLab — AI-parsed supplier emails, ready to ship',
    template: '%s · PromptLab',
  },
  description:
    'AI-powered email parsing platform for procurement teams. Connect Gmail / Microsoft 365 / IMAP, let AI extract supplier data (POs, RFQs, invoices) with confidence scoring, review, and export to CSV / XLSX.',
  openGraph: {
    title: 'PromptLab',
    description: 'AI-parsed supplier emails, ready to ship.',
    url: 'https://trypromptlab.com',
    siteName: 'PromptLab',
    locale: 'en_US',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
