'use client';

/**
 * Account list/detail hooks (TASK-063).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  connectImap,
  connectOAuth,
  getAccount,
  listAccounts,
  listSyncEvents,
  pauseAccount,
  reauthAccount,
  resumeAccount,
} from '../api/client';
import type { ImapConnectInput, OAuthConnectInput } from '../types';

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
      if (typeof window !== 'undefined') {
        window.location.href = authorize_url;
      }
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
      if (typeof window !== 'undefined') {
        window.location.href = authorize_url;
      }
      return authorize_url;
    },
  });
}
