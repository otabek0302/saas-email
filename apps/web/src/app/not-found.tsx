import Link from 'next/link';

/**
 * Global 404 page.
 * Rendered by Next.js App Router when no route matches.
 */
export default function NotFound() {
 // Linear-style: minimal, centered, small heading, one small button.
 return (
 <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 py-12 text-center">
 <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
 404 · Not found
 </p>
 <h1 className="text-2xl font-semibold tracking-tight text-foreground">
 This page doesn&apos;t exist
 </h1>
 <p className="max-w-md text-sm text-muted-foreground">
 You might have followed a stale link, or this route was moved.
 </p>
 <Link
 href="/"
 className="mt-2 inline-flex h-9 items-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 Back to PromptLab
 </Link>
 </main>
 );
}
