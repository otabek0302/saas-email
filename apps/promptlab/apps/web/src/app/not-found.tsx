import Link from 'next/link';

/**
 * Global 404 page (TASK-000A).
 * Rendered by Next.js App Router when no route matches.
 */
export default function NotFound() {
 return (
 <main className="container mx-auto flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-24 text-center">
 <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
 404 · not found
 </p>
 <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
 This page doesn&apos;t exist
 </h1>
 <p className="max-w-md text-base text-muted-foreground">
 You might have followed a stale link, or this route was moved. Head back home and try again.
 </p>
 <Link
 href="/"
 className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 Back to PromptLab
 </Link>
 </main>
 );
}
