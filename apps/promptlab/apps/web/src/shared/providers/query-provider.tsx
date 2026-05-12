'use client';

/**
 * QueryProvider — singleton TanStack Query client for the (app) group.
 *
 * Configured for the inbox + dashboard use cases:
 *  - 30s stale on read queries (matches WS push cadence)
 *  - 1 retry (no thundering herd on rate limits)
 *  - keep cached data on background refetch
 *
 * Other agents (auth/workspace/billing) should consume the same provider
 * via the app-group layout once they ship it; we expose it here so the
 * inbox page works standalone today.
 */
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

interface QueryProviderProps {
  children: React.ReactNode;
}

export function QueryProvider({ children }: QueryProviderProps) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
