'use client';

/**
 * Invite-form (TASK-024).
 *
 * Fields: email + role + optional message. On success: invalidates the
 * invites query so the pending list on the page updates immediately.
 * Blocks submit when at seat cap on Enterprise.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/features/auth/components/zod-resolver';
import { RoleSelect } from './RoleSelect';
import {
  inviteSchema,
  type InviteInput,
} from '@/features/workspace/api/client';
import { useCreateInvite } from '@/features/workspace/hooks/use-workspace';

interface Props {
  workspaceId: string;
  seatUsed: number;
  seatLimit: number;
  /** When the workspace plan consumes seats (enterprise). */
  consumesSeat: boolean;
  defaultRole?: InviteInput['role'];
  /** Optional callback after a successful invite — page can refresh list. */
  onSent?: () => void;
}

export function InviteForm({
  workspaceId,
  seatUsed,
  seatLimit,
  consumesSeat,
  defaultRole = 'workspace_member',
  onSent,
}: Props) {
  const router = useRouter();
  const create = useCreateInvite(workspaceId);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: defaultRole, message: '' },
    mode: 'onBlur',
  });

  const role = watch('role');
  const message = watch('message') ?? '';

  const atCap = consumesSeat && seatUsed >= seatLimit;

  async function onSubmit(values: InviteInput) {
    setSubmitError(null);
    try {
      const invite = await create.mutateAsync(values);
      setSentTo(invite.email);
      reset({ email: '', role: defaultRole, message: '' });
      onSent?.();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not send invite');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {atCap ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-destructive">All {seatLimit} seats are used.</p>
          <p className="mt-1 text-muted-foreground">
            Remove a member or upgrade your plan to invite more teammates.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => router.push('/settings/billing')}
          >
            Add seats
          </Button>
        </div>
      ) : null}

      <FormField
        id="invite-email"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        placeholder="teammate@acme.com"
        {...register('email')}
        error={errors.email?.message}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invite-role">Role</Label>
        <RoleSelect
          id="invite-role"
          value={role}
          onChange={(r) =>
            setValue('role', r as InviteInput['role'], { shouldValidate: true })
          }
        />
        <p className="text-xs text-muted-foreground">
          You can change a member's role any time after they join.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invite-message">Message (optional)</Label>
        <Textarea
          id="invite-message"
          rows={3}
          maxLength={500}
          placeholder="Adding you to our procurement workspace — let me know once you're in."
          {...register('message')}
          aria-describedby="invite-message-hint"
        />
        <p id="invite-message-hint" className="text-right text-xs text-muted-foreground">
          {message.length}/500
        </p>
      </div>

      {submitError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}
      {sentTo ? (
        <p
          role="status"
          className="rounded-md border border-success/30 bg-success/5 px-3 py-2 text-sm text-success"
        >
          Invite sent to <span className="font-mono">{sentTo}</span>.
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || create.isPending || atCap}>
          {isSubmitting || create.isPending ? 'Sending…' : 'Send invite'}
        </Button>
      </div>
    </form>
  );
}
