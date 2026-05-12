'use client';

/**
 * Generic IMAP connect form (TASK-063).
 *
 * RHF + Zod per the typescript/coding-style and patterns rules.
 *
 * NOTE on secrets: the password is bound to a controlled input but never
 * persisted on the client side. We POST it server-side where it's encrypted
 * with the connector service's KMS key (TASK-058 owned by api agent).
 */
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';

import type { BackfillWindow, ImapConnectInput } from '../types';

const imapSchema = z.object({
  host: z.string().min(3, 'Server hostname is required'),
  port: z
    .number({ invalid_type_error: 'Port must be a number' })
    .int()
    .min(1)
    .max(65535),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password or app-token is required'),
  use_ssl: z.boolean(),
});

type ImapFormValues = z.infer<typeof imapSchema>;

interface ImapFormProps {
  backfillWindow: BackfillWindow;
  onSubmit: (input: ImapConnectInput) => Promise<void> | void;
  isSubmitting?: boolean;
  serverError?: string | null;
}

export function ImapForm({
  backfillWindow,
  onSubmit,
  isSubmitting = false,
  serverError = null,
}: ImapFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<ImapFormValues>({
    defaultValues: {
      host: '',
      port: 993,
      email: '',
      password: '',
      use_ssl: true,
    },
  });

  const useSsl = watch('use_ssl');

  const submit = handleSubmit(async (values) => {
    const parsed = imapSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ImapFormValues | undefined;
        if (field) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }
    await onSubmit({ ...parsed.data, backfill_window: backfillWindow });
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="imap-host">IMAP server</Label>
          <Input
            id="imap-host"
            placeholder="imap.example.com"
            autoComplete="off"
            {...register('host')}
          />
          {errors.host ? (
            <p className="text-xs text-destructive">{errors.host.message}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="imap-port">Port</Label>
          <Input
            id="imap-port"
            type="number"
            inputMode="numeric"
            {...register('port', { valueAsNumber: true })}
          />
          {errors.port ? (
            <p className="text-xs text-destructive">{errors.port.message}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="imap-email">Mailbox email</Label>
        <Input
          id="imap-email"
          type="email"
          placeholder="ops@example.com"
          autoComplete="email"
          {...register('email')}
        />
        {errors.email ? (
          <p className="text-xs text-destructive">{errors.email.message}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="imap-password">Password or app token</Label>
        <Input
          id="imap-password"
          type="password"
          autoComplete="current-password"
          {...register('password')}
        />
        {errors.password ? (
          <p className="text-xs text-destructive">{errors.password.message}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Use a provider-specific app token where available. Encrypted at rest
          on our servers.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm text-foreground">
        <Checkbox
          id="imap-ssl"
          checked={useSsl}
          onCheckedChange={(c) => setValue('use_ssl', c === true)}
        />
        <span>Use SSL/TLS (recommended)</span>
      </label>

      {serverError ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive" role="alert">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="self-start">
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Connecting…
          </>
        ) : (
          'Connect IMAP'
        )}
      </Button>
    </form>
  );
}
