'use client';

/**
 * /rules — extraction-rules list view.
 *
 * Uses a Dialog for "+ New Rule" rather than a separate /rules/new route
 * — spec said Dialog is fine and it keeps the user's filter state in
 * memory if they bounce in and out. A dedicated /rules/new route also
 * exists for deep-linking ("Create a rule" CTAs from other places).
 */
import * as React from 'react';
import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RuleList } from '@/features/extraction-rules/components/RuleList';
import { RuleBuilderForm } from '@/features/extraction-rules/components/RuleBuilderForm';

export default function RulesPage() {
  const [open, setOpen] = React.useState(false);

  return (
    <main className="container mx-auto flex flex-col gap-6 px-4 py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /rules
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Extraction rules
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Define what to extract from incoming messages. Each rule combines
            filters (sender, subject, date) with the data types you want
            parsed — contacts, invoices, attachments, or full body text.
          </p>
        </div>
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden /> New rule
        </Button>
      </header>

      <RuleList onCreateClick={() => setOpen(true)} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New extraction rule</DialogTitle>
            <DialogDescription>
              Fill in basics, pick filters, then save. After saving you can
              preview against the last 50 messages before running.
            </DialogDescription>
          </DialogHeader>
          <RuleBuilderForm
            onCancel={() => setOpen(false)}
            onCreated={() => {
              // Keep the dialog open so the user can preview the freshly
              // created rule. Closing is on the explicit "Close" button.
            }}
          />
        </DialogContent>
      </Dialog>
    </main>
  );
}
