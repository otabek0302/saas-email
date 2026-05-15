'use client';

/**
 * Account list/detail hooks (TASK-063).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  connectImap,
  connectOAuth,
  disconnectAccount,
  getAccount,
  listAccounts,
  listSyncEvents,
  pauseAccount,
  reauthAccount,
  resumeAccount,
  triggerSync,
} from '../api/client';
import type { ImapConnectInput, OAuthConnectInput } from '../types';

/**
 * Whether an authorize URL is same-origin (mock mode bouncing back to
 * `/integrations?mock_oauth=...`) or a real external provider
 * URL like `https://accounts.google.com/...`.
 */
function isRelativeAuthorizeUrl(authorizeUrl: string): boolean {
  return authorizeUrl.startsWith('/');
}

function redirectToAuthorize(authorizeUrl: string): void {
  if (typeof window === 'undefined') return;
  // For external (real OAuth) URLs we MUST do a full navigation. For
  // same-origin mock URLs the caller is expected to soft-navigate via
  // the Next router so the in-memory mock store is preserved.
  if (!isRelativeAuthorizeUrl(authorizeUrl)) {
    window.location.href = authorizeUrl;
  }
}

const ACCOUNTS_KEY = ['accounts'] as const;
const ACCOUNT_KEY = (id: string) => ['accounts', id] as const;
const SYNC_EVENTS_KEY = (id: string) => ['accounts', id, 'sync-events'] as const;

export function useAccounts() {
  return useQuery({
    queryKey: ACCOUNTS_KEY,
    queryFn: listAccounts,
    staleTime: 30 * 1000,
  });
}

export function useAccount(id: string | null) {
  return useQuery({
    queryKey: id ? ACCOUNT_KEY(id) : ['accounts', 'none'],
    queryFn: () => getAccount(id as string),
    enabled: Boolean(id),
  });
}

export function useSyncEvents(accountId: string | null) {
  return useQuery({
    queryKey: accountId ? SYNC_EVENTS_KEY(accountId) : ['accounts', 'none', 'sync-events'],
    queryFn: () => listSyncEvents(accountId as string),
    enabled: Boolean(accountId),
  });
}

export function useConnectOAuth() {
  return useMutation({
    mutationFn: async (input: OAuthConnectInput) => {
      const { authorize_url } = await connectOAuth(input);
      redirectToAuthorize(authorize_url);
      return authorize_url;
    },
  });
}

export function useConnectImap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImapConnectInput) => connectImap(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
    },
  });
}

export function usePauseAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pauseAccount(id),
    onSuccess: (data) => {
      qc.setQueryData(ACCOUNT_KEY(data.id), data);
      qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
    },
  });
}

export function useResumeAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resumeAccount(id),
    onSuccess: (data) => {
      qc.setQueryData(ACCOUNT_KEY(data.id), data);
      qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
    },
  });
}

export function useReauthAccount() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { authorize_url } = await reauthAccount(id);
      redirectToAuthorize(authorize_url);
      return authorize_url;
    },
  });
}

export function useDisconnectAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => disconnectAccount(id),
    onSuccess: (_data, id) => {
      qc.removeQueries({ queryKey: ACCOUNT_KEY(id) });
      qc.invalidateQueries({ queryKey: ACCOUNTS_KEY });
    },
  });
}

export function useTriggerSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; periodDays?: 30 | 90 | 180 }) =>
      triggerSync(input.id, input.periodDays),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ACCOUNT_KEY(id) });
      qc.invalidateQueries({ queryKey: SYNC_EVENTS_KEY(id) });
    },
  });
}
