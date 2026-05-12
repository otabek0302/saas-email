'use client';

/**
 * Per-page query client boundary used by every auth/workspace page in
 * this slice. Keeps each page renderable in isolation (no dependency on
 * a layout-level provider that's owned by another agent).
 *
 * If the parent layout already mounts a QueryClientProvider, the nested
 * provider here simply shadows it for this subtree — harmless.
 */

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function AuthPageProviders({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
