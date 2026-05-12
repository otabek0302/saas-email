'use client';

/**
 * Live sync-progress hook (TASK-063).
 *
 * Worker spec §3 specifies WS /ws/sync/:accountId — we wrap that connection
 * in a typed hook so the UI can render a smooth progress bar without each
 * component re-implementing the socket dance.
 *
 * Falls back to a stubbed in-memory simulator in mock mode so reviewers can
 * see the progress affordance without a backend.
 */
import * as React from 'react';

import type { SyncProgress } from '../types';

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_ACCOUNTS !== 'false';
const WS_BASE =
  process.env.NEXT_PUBLIC_WS_BASE_URL ?? (typeof window !== 'undefined' ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}` : '');

interface UseSyncProgressResult {
  progress: SyncProgress | null;
  error: string | null;
  isConnected: boolean;
}

export function useSyncProgress(accountId: string | null): UseSyncProgressResult {
  const [progress, setProgress] = React.useState<SyncProgress | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isConnected, setIsConnected] = React.useState(false);

  React.useEffect(() => {
    if (!accountId) {
      setProgress(null);
      setError(null);
      setIsConnected(false);
      return;
    }

    if (USE_MOCK) {
      // Simulate a 5-second mock sync.
      setIsConnected(true);
      const start = Date.now();
      const total = 240;
      const interval = setInterval(() => {
        const elapsed = (Date.now() - start) / 5000;
        const fetched = Math.min(total, Math.floor(total * elapsed));
        const parsed = Math.max(0, fetched - 6);
        setProgress({
          account_id: accountId,
          status: fetched >= total ? 'completed' : 'running',
          messages_fetched: fetched,
          messages_parsed: parsed,
          estimated_total: total,
          updated_at: new Date().toISOString(),
        });
        if (fetched >= total) {
          clearInterval(interval);
        }
      }, 250);
      return () => {
        clearInterval(interval);
        setIsConnected(false);
      };
    }

    let socket: WebSocket | null = null;
    try {
      socket = new WebSocket(`${WS_BASE}/ws/sync/${accountId}`);
      socket.onopen = () => setIsConnected(true);
      socket.onclose = () => setIsConnected(false);
      socket.onerror = () => setError('Lost connection to sync stream');
      socket.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data) as SyncProgress;
          setProgress(data);
        } catch {
          setError('Malformed sync message');
        }
      };
    } catch (e) {
      setError((e as Error).message ?? 'WebSocket init failed');
    }

    return () => {
      socket?.close();
    };
  }, [accountId]);

  return { progress, error, isConnected };
}
