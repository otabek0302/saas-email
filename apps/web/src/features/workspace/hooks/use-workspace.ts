'use client';

/**
 * Workspace queries + mutations.
 *
 * Each mutation invalidates the matching query so the UI reflects fresh
 * state without manual `refetch()` calls. All mutations hit the real
 * `/api/workspaces/*` surface — no mock fallback.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  workspaceApi,
  type WorkspaceSettings,
  type WorkspaceSettingsInput,
  type WorkspaceSummary,
} from '@/features/workspace/api/client';

const keys = {
  myWorkspaces: ['workspace', 'mine'] as const,
  settings: (wsId: string) => ['workspace', wsId, 'settings'] as const,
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

