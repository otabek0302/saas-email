'use client';

/**
 * /rules/new — standalone create page.
 *
 * The list page uses a Dialog for the same form; this route exists so
 * external CTAs (onboarding flow, empty-state buttons elsewhere) can
 * deep-link to "create a rule" without first loading the list.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { toast } from '@/shared/components/toaster';
import { RuleBuilderForm } from '@/features/extraction-rules/components/RuleBuilderForm';

export default function NewRulePage() {
  const router = useRouter();

  return (
    <main className="container mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href="/rules">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Rules
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          New extraction rule
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Define filters and pick the data types to extract. Preview the
          rule on a 50-message sample before running it against the full
          inbox.
        </p>
      </header>

      <RuleBuilderForm
        onCancel={() => router.push('/rules')}
        onCreated={() => {
          // Toast already fires inside the form; navigate back to list
          // after the form's internal "Close" press would be one more
          // click. Send users straight to /rules so they see their new
          // rule in context.
          toast.message('Rule saved — preview from the list page if needed.');
          router.push('/rules');
        }}
      />
    </main>
  );
}
