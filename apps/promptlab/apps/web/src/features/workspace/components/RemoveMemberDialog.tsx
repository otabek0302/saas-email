'use client';

/**
 * Confirmation modal for removing a workspace member (TASK-023).
 *
 * Self-contained Radix dialog (avoids depending on shared/components/dialog
 * that builder-7-design owns). Renders a portal'd backdrop, traps focus,
 * and exposes ESC + outside-click to dismiss.
 *
 * One concern per file (HARD CONTRACT).
 */

import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  memberEmail: string;
  onConfirm: () => Promise<void>;
  isPending?: boolean;
}

export function RemoveMemberDialog({
  open,
  onOpenChange,
  memberName,
  memberEmail,
  onConfirm,
  isPending,
}: Props) {
  const [error, setError] = React.useState<string | null>(null);
  async function handleConfirm() {
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove member');
    }
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-lg focus:outline-none"
          aria-describedby="remove-desc"
        >
          <Dialog.Title className="text-lg font-semibold text-foreground">
            Remove {memberName}?
          </Dialog.Title>
          <Dialog.Description id="remove-desc" className="mt-2 text-sm text-muted-foreground">
            <span className="font-mono">{memberEmail}</span> will lose access to this workspace
            immediately. Their confirmed records remain in audit history. This action can be
            reversed only by re-inviting them.
          </Dialog.Description>

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="outline" disabled={isPending}>
                Cancel
              </Button>
            </Dialog.Close>
            <Button variant="destructive" onClick={handleConfirm} disabled={isPending}>
              {isPending ? 'Removing…' : 'Remove member'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
