'use client';

/**
 * Disconnect confirmation dialog (TASK-063).
 *
 * Worker spec §3 notes that the Process C confirmation lives in
 * builder-7-admin-misc; this component is a thin shim that just OPENS the
 * dialog and exposes a callback. The admin agent provides the actual
 * "type to confirm" pattern in a follow-up.
 */
import * as React from 'react';
import { Loader2, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type { EmailAccount } from '../types';

interface DisconnectDialogProps {
  account: EmailAccount;
  onConfirm: () => Promise<void> | void;
  isConfirming?: boolean;
}

export function DisconnectDialog({
  account,
  onConfirm,
  isConfirming = false,
}: DisconnectDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState('');
  const canConfirm = typed.trim().toLowerCase() === account.email.toLowerCase();

  const handleConfirm = async () => {
    if (!canConfirm) return;
    await onConfirm();
    setOpen(false);
    setTyped('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive" className="gap-2">
          <Trash2 className="h-4 w-4" />
          Disconnect
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Disconnect this mailbox?</DialogTitle>
          <DialogDescription>
            We&apos;ll stop syncing new mail immediately. Already-parsed
            records stay in your workspace for your retention window.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="disconnect-confirm">
            Type <span className="font-mono">{account.email}</span> to confirm
          </Label>
          <Input
            id="disconnect-confirm"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={!canConfirm || isConfirming}
          >
            {isConfirming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Disconnecting…
              </>
            ) : (
              'Yes, disconnect'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
