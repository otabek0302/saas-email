'use client';

/**
 * useLiveRecords — subscribes to /ws/notifications for
 * `extraction.record.created` events and prepends new rows
 * to the cache with a "flash" tag the table reads to animate.
 *
 * Falls back to no-op when WebSocket unavailable (SSR / mock).
 * TODO(ws-handoff): real WS endpoint wired by TASK-051 / TASK-052.
 */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ExtractedRecord, PaginatedExtracted } from '../types';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? '';
const ENABLE_WS = process.env.NEXT_PUBLIC_USE_MOCK_INBOX === 'false' && WS_URL;

interface UseLiveRecordsResult {
  flashIds: Set<string>;
  clearFlash: (id: string) => void;
  lastReceivedId: string | null;
}

export function useLiveRecords(): UseLiveRecordsResult {
  const qc = useQueryClient();
  const [flashIds, setFlashIds] = useState<Set<string>>(() => new Set());
  const [lastReceivedId, setLastReceivedId] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!ENABLE_WS) return;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (cancelled) return;
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.addEventListener('message', (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type: string;
            record?: ExtractedRecord;
          };
          if (payload.type === 'extraction.record.created' && payload.record) {
            const incoming = payload.record;
            setFlashIds((prev) => new Set(prev).add(incoming.id));
            setLastReceivedId(incoming.id);

            // Prepend into every inbox query cache.
            qc.setQueriesData<PaginatedExtracted>(
              { queryKey: ['inbox', 'extracted'] },
              (old) => {
                if (!old) return old;
                if (old.records.some((r) => r.id === incoming.id)) return old;
                return {
                  ...old,
                  records: [incoming, ...old.records],
                  total: old.total + 1,
                };
              },
            );
          }
        } catch {
          /* malformed payload — ignore */
        }
      });

      ws.addEventListener('close', () => {
        if (cancelled) return;
        retryTimer = setTimeout(connect, 5_000);
      });
    }

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, [qc]);

  function clearFlash(id: string) {
    setFlashIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  return { flashIds, clearFlash, lastReceivedId };
}
