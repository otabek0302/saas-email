'use client';

/**
 * Workspace settings form (TASK-023).
 *
 * Edits: name, domain (optional), timezone, default currency,
 * confidence-threshold (0.5..0.99), auto-confirm toggle.
 * Owner/Admin only; non-admins see a read-only view (page-level gate;
 * here we just trust the prop).
 */

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/features/auth/components/zod-resolver';
import {
  workspaceSettingsSchema,
  type WorkspaceSettings,
  type WorkspaceSettingsInput,
} from '@/features/workspace/api/client';
import { useUpdateWorkspaceSettings } from '@/features/workspace/hooks/use-workspace';

interface Props {
  workspace: WorkspaceSettings;
  workspaceId: string;
  canEdit: boolean;
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CNY', 'INR', 'BRL'] as const;
const TIMEZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
] as const;

export function WorkspaceSettingsForm({ workspace, workspaceId, canEdit }: Props) {
  const update = useUpdateWorkspaceSettings(workspaceId);
  const [saved, setSaved] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<WorkspaceSettingsInput>({
    resolver: zodResolver(workspaceSettingsSchema),
    defaultValues: {
      name: workspace.name,
      domain: workspace.domain ?? '',
      timezone: workspace.timezone,
      defaultCurrency: workspace.defaultCurrency,
      confidenceThreshold: workspace.confidenceThreshold,
      autoConfirmEnabled: workspace.autoConfirmEnabled,
    },
    mode: 'onBlur',
  });

  const timezone = watch('timezone');
  const currency = watch('defaultCurrency');
  const threshold = watch('confidenceThreshold');
  const autoConfirm = watch('autoConfirmEnabled');

  async function onSubmit(values: WorkspaceSettingsInput) {
    setSubmitError(null);
    setSaved(false);
    try {
      await update.mutateAsync(values);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save workspace');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <fieldset disabled={!canEdit} className="contents">
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">General</h2>
          <FormField
            id="ws-name"
            label="Workspace name"
            required
            {...register('name')}
            error={errors.name?.message}
          />
          <FormField
            id="ws-domain"
            label="Email domain (optional)"
            hint="Used to auto-suggest invites from your team. e.g. acme.com"
            placeholder="acme.com"
            {...register('domain')}
            error={errors.domain?.message}
          />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">Localization</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ws-timezone">Timezone</Label>
              <Select
                value={timezone}
                onValueChange={(v) =>
                  setValue('timezone', v, { shouldDirty: true, shouldValidate: true })
                }
                disabled={!canEdit}
              >
                <SelectTrigger id="ws-timezone">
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
              <Label htmlFor="ws-currency">Default currency</Label>
              <Select
                value={currency}
                onValueChange={(v) =>
                  setValue('defaultCurrency', v, { shouldDirty: true, shouldValidate: true })
                }
                disabled={!canEdit}
              >
                <SelectTrigger id="ws-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">AI extraction</h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ws-threshold">
              Confidence threshold ·{' '}
              <span className="font-mono text-foreground">{threshold.toFixed(2)}</span>
            </Label>
            <Input
              id="ws-threshold"
              type="range"
              min={0.5}
              max={0.99}
              step={0.01}
              value={threshold}
              onChange={(e) =>
                setValue('confidenceThreshold', Number(e.target.value), {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              aria-describedby="ws-threshold-hint"
              className="h-2 cursor-pointer p-0"
            />
            <p id="ws-threshold-hint" className="text-xs text-muted-foreground">
              Records below this confidence are flagged <strong>needs-review</strong>.
            </p>
            {errors.confidenceThreshold ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.confidenceThreshold.message}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <Label htmlFor="ws-auto-confirm" className="cursor-pointer text-foreground">
                Auto-confirm high-confidence records
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                When every field is above the threshold, mark <strong>confirmed</strong>{' '}
                automatically. Off by default.
              </p>
            </div>
            <Switch
              id="ws-auto-confirm"
              checked={Boolean(autoConfirm)}
              onCheckedChange={(c) =>
                setValue('autoConfirmEnabled', c, { shouldDirty: true })
              }
              aria-label="Toggle auto-confirm"
            />
          </div>
        </section>
      </fieldset>

      {submitError ? (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">
          Workspace updated.
        </p>
      ) : null}

      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || isSubmitting || update.isPending}>
            {isSubmitting || update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Only Owners and Admins can edit workspace settings.
        </p>
      )}
    </form>
  );
}
