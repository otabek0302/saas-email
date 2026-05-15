'use client';

/**
 * Workspace queries + mutations.
 *
 * Each mutation invalidates the matching query so the UI reflects fresh
 * state without manual `refetch()` calls. All mutations hit the real
 * `/api/workspaces/*` surface — no mock fallback.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkspaceRole } from '@promptlab/types';
import {
  workspaceApi,
  type InviteInput,
  type InvitePending,
  type Member,
  type WorkspaceSettings,
  type WorkspaceSettingsInput,
  type WorkspaceSummary,
} from '@/features/workspace/api/client';

const keys = {
  myWorkspaces: ['workspace', 'mine'] as const,
  settings: (wsId: string) => ['workspace', wsId, 'settings'] as const,
  members: (wsId: string) => ['workspace', wsId, 'members'] as const,
  invites: (wsId: string) => ['workspace', wsId, 'invites'] as const,
};

/** List every workspace the signed-in user has access to. */
export function useMyWorkspaces() {
  return useQuery<WorkspaceSummary[], Error>({
    queryKey: keys.myWorkspaces,
    queryFn: () => workspaceApi.listMyWorkspaces(),
    staleTime: 60_000,
  });
}

/** Create a new workspace and refetch the list. */
export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation<WorkspaceSummary | null, Error, string>({
    mutationFn: (name) => workspaceApi.createWorkspace(name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.myWorkspaces });
    },
  });
}

/** GET /api/workspaces/:id. */
export function useWorkspaceSettings(workspaceId: string | null) {
  return useQuery<WorkspaceSettings, Error>({
    queryKey: workspaceId ? keys.settings(workspaceId) : ['workspace', 'noop'],
    queryFn: () => workspaceApi.getSettings(workspaceId as string),
    enabled: Boolean(workspaceId),
    staleTime: 30_000,
  });
}

/**
 * PATCH /api/workspaces/:id.
 *
 * Accepts the legacy `WorkspaceSettingsInput` shape (`{ name,
 * confidenceThreshold }`) and maps it to the API's snake-case payload
 * (`{ name, autoConfirmThreshold }`).
 */
export function useUpdateWorkspaceSettings(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<WorkspaceSettings, Error, WorkspaceSettingsInput>({
    mutationFn: (input) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.updateWorkspace(workspaceId, {
        name: input.name,
        autoConfirmThreshold: input.confidenceThreshold,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.myWorkspaces });
      if (workspaceId) {
        void qc.invalidateQueries({ queryKey: keys.settings(workspaceId) });
      }
    },
  });
}

/** DELETE /api/workspaces/:id. */
export function useDeleteWorkspace(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: () => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.deleteWorkspace(workspaceId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.myWorkspaces });
      if (workspaceId) {
        void qc.removeQueries({ queryKey: keys.settings(workspaceId) });
      }
    },
  });
}

export function useMembers(workspaceId: string | null) {
  return useQuery<Member[], Error>({
    queryKey: workspaceId ? keys.members(workspaceId) : ['workspace', 'noop-members'],
    queryFn: () => workspaceApi.listMembers(workspaceId as string),
    enabled: Boolean(workspaceId),
    staleTime: 15_000,
  });
}

export function useChangeMemberRole(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<Member, Error, { memberId: string; role: WorkspaceRole }>({
    mutationFn: ({ memberId, role }) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.changeRole(workspaceId, memberId, role);
    },
    onSuccess: () => {
      if (workspaceId) {
        void qc.invalidateQueries({ queryKey: keys.members(workspaceId) });
      }
    },
  });
}

export function useRemoveMember(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<{ removed: true }, Error, string>({
    mutationFn: (memberId) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.removeMember(workspaceId, memberId);
    },
    onSuccess: () => {
      if (workspaceId) {
        void qc.invalidateQueries({ queryKey: keys.members(workspaceId) });
      }
    },
  });
}

export function useInvites(workspaceId: string | null) {
  return useQuery<InvitePending[], Error>({
    queryKey: workspaceId ? keys.invites(workspaceId) : ['workspace', 'noop-invites'],
    queryFn: () => workspaceApi.listInvites(workspaceId as string),
    enabled: Boolean(workspaceId),
    staleTime: 15_000,
  });
}

export function useCreateInvite(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<InvitePending, Error, InviteInput>({
    mutationFn: (input) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.createInvite(workspaceId, input);
    },
    onSuccess: () => {
      if (workspaceId) {
        void qc.invalidateQueries({ queryKey: keys.invites(workspaceId) });
        void qc.invalidateQueries({ queryKey: keys.settings(workspaceId) });
      }
    },
  });
}

export function useRevokeInvite(workspaceId: string | null) {
  const qc = useQueryClient();
  return useMutation<{ revoked: true }, Error, string>({
    mutationFn: (inviteId) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.revokeInvite(workspaceId, inviteId);
    },
    onSuccess: () => {
      if (workspaceId) {
        void qc.invalidateQueries({ queryKey: keys.invites(workspaceId) });
      }
    },
  });
}

export function useResendInvite(workspaceId: string | null) {
  return useMutation<{ sent: true }, Error, string>({
    mutationFn: (inviteId) => {
      if (!workspaceId) throw new Error('Workspace not selected');
      return workspaceApi.resendInvite(workspaceId, inviteId);
    },
  });
}
