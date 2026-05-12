'use client';

/**
 * Compact role selector used in MembersTable + InviteForm (TASK-023 / TASK-024).
 *
 * Owners can't be re-assigned through this component — there's exactly one
 * owner per workspace, transferred separately. We surface that as a
 * disabled "Owner" option when `allowOwner` is true (display-only).
 *
 * One concern per file (HARD CONTRACT) — static role list lives here.
 */

import * as React from 'react';
import type { WorkspaceRole } from '@promptlab/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Props {
  value: WorkspaceRole;
  onChange: (role: WorkspaceRole) => void;
  /** When true, includes an `Owner` (disabled) option for display purposes. */
  allowOwner?: boolean;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function RoleSelect({
  value,
  onChange,
  allowOwner,
  disabled,
  id,
  ariaLabel = 'Member role',
}: Props) {
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v as WorkspaceRole)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className="w-[180px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allowOwner ? (
          <SelectItem value="workspace_owner" disabled>
            Owner
          </SelectItem>
        ) : null}
        <SelectItem value="workspace_admin">Admin</SelectItem>
        <SelectItem value="workspace_reviewer">Reviewer</SelectItem>
        <SelectItem value="workspace_member">Member</SelectItem>
      </SelectContent>
    </Select>
  );
}

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  workspace_owner: 'Owner',
  workspace_admin: 'Admin',
  workspace_reviewer: 'Reviewer',
  workspace_member: 'Member',
};

export const ROLE_DESCRIPTIONS: Record<WorkspaceRole, string> = {
  workspace_owner: 'Full control, including billing and deletion.',
  workspace_admin: 'Manage members, settings, integrations.',
  workspace_reviewer: 'Confirm/reject records; cannot manage members.',
  workspace_member: 'Read access; cannot confirm or reject.',
};
