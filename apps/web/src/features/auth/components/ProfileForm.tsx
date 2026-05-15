'use client';

/**
 * Account profile form.
 *
 * Editable: name, timezone, locale, marketing opt-in.
 * Email is read-only (changing email is a separate flow — re-verification
 * required; not yet exposed by the backend).
 */

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from './FormField';
import { Label } from '@/components/ui/label';
import { profileSchema, type ProfileInput, type SessionUser } from '@/features/auth/api/client';
import { useUpdateProfile } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

interface Props {
  user: SessionUser;
}

const TIMEZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
  'America/Chicago',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Madrid',
  'Africa/Lagos',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Australia/Sydney',
] as const;

const LOCALES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'pt', label: 'Português' },
  { value: 'ja', label: '日本語' },
] as const;

export function ProfileForm({ user }: Props) {
  const update = useUpdateProfile();
  const [saved, setSaved] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      timezone: user.timezone,
      locale: user.locale,
      marketingOptIn: user.marketingOptIn,
    },
    mode: 'onBlur',
  });

  const timezone = watch('timezone');
  const locale = watch('locale');
  const marketingOptIn = watch('marketingOptIn');

  async function onSubmit(values: ProfileInput) {
    setSubmitError(null);
    setSaved(false);
    try {
      await update.mutateAsync(values);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save profile');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id="profile-first-name"
          label="First name"
          autoComplete="given-name"
          required
          {...register('firstName')}
          error={errors.firstName?.message}
        />
        <FormField
          id="profile-last-name"
          label="Last name"
          autoComplete="family-name"
          required
          {...register('lastName')}
          error={errors.lastName?.message}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-email">Email</Label>
        <input
          id="profile-email"
          type="email"
          value={user.email}
          readOnly
          className="flex h-10 w-full cursor-not-allowed rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground"
          aria-describedby="profile-email-hint"
        />
        <p id="profile-email-hint" className="text-xs text-muted-foreground">
          Email changes require re-verification.{' '}
          {user.emailVerified ? 'Verified.' : 'Not yet verified.'}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-timezone">Timezone</Label>
        <Select
          value={timezone}
          onValueChange={(v) => setValue('timezone', v, { shouldDirty: true, shouldValidate: true })}
        >
          <SelectTrigger id="profile-timezone" aria-label="Timezone">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIMEZONES.map((tz) => (
              <SelectItem key={tz} value={tz}>
                {tz}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-locale">Language</Label>
        <Select
          value={locale}
          onValueChange={(v) => setValue('locale', v, { shouldDirty: true, shouldValidate: true })}
        >
          <SelectTrigger id="profile-locale" aria-label="Language">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((l) => (
              <SelectItem key={l.value} value={l.value}>
                {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between rounded-md border border-border p-3">
        <div>
          <Label htmlFor="profile-marketing" className="cursor-pointer text-foreground">
            Product updates & tips
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Occasional emails — new features, integrations, best practices. Off by default.
          </p>
        </div>
        <Switch
          id="profile-marketing"
          checked={Boolean(marketingOptIn)}
          onCheckedChange={(c) => setValue('marketingOptIn', c, { shouldDirty: true })}
          aria-label="Toggle marketing emails"
        />
      </div>

      {submitError ? (
        <p role="alert" className="text-sm text-destructive">{submitError}</p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">Saved.</p>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={!isDirty || isSubmitting || update.isPending}
        >
          {isSubmitting || update.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
