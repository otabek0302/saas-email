'use client';

import * as React from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';
import type { ApiResponse } from '@/shared/lib/api-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from './toaster';

export interface UseApiResponseOptions {
  /** Show a toast on error (default true). */
  toastOnError?: boolean;
  /** Optional custom error label prefix. */
  errorPrefix?: string;
}

/**
 * Consumer hook for an in-flight `Promise<ApiResponse<T>>`. Manages loading,
 * error, and data state; surfaces a toast on error by default.
 */
export function useApiResponse<T>(
  loader: () => Promise<ApiResponse<T>>,
  deps: React.DependencyList = [],
  options: UseApiResponseOptions = {},
): {
  data: T | undefined;
  error: string | undefined;
  isLoading: boolean;
  reload: () => void;
} {
  const { toastOnError = true, errorPrefix } = options;
  const [state, setState] = React.useState<{
    data: T | undefined;
    error: string | undefined;
    isLoading: boolean;
  }>({ data: undefined, error: undefined, isLoading: true });

  const run = React.useCallback(async () => {
    setState((s) => ({ ...s, isLoading: true, error: undefined }));
    const res = await loader();
    if (res.success && res.data !== undefined) {
      setState({ data: res.data, error: undefined, isLoading: false });
      return;
    }
    const message = res.error ?? 'Unknown error';
    setState({ data: undefined, error: message, isLoading: false });
    if (toastOnError) {
      toast.error(errorPrefix ? `${errorPrefix}: ${message}` : message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  React.useEffect(() => {
    void run();
  }, [run]);

  return { ...state, reload: () => void run() };
}

export interface ApiResponseViewProps<T> {
  state: {
    data: T | undefined;
    error: string | undefined;
    isLoading: boolean;
    reload?: () => void;
  };
  children: (data: T) => React.ReactNode;
  loadingFallback?: React.ReactNode;
  emptyFallback?: React.ReactNode;
}

/**
 * Default UI for an ApiResponse-shaped state: skeleton during load, error
 * panel with retry on failure, render-prop body on success.
 */
export function ApiResponseView<T>({
  state,
  children,
  loadingFallback,
  emptyFallback,
}: ApiResponseViewProps<T>) {
  if (state.isLoading) {
    return <>{loadingFallback ?? <Skeleton className="h-24 w-full" />}</>;
  }
  if (state.error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground"
      >
        <div className="flex items-center gap-2 font-medium text-destructive">
          <AlertTriangle className="h-4 w-4" />
          Something went wrong
        </div>
        <p className="text-muted-foreground">{state.error}</p>
        {state.reload && (
          <Button size="sm" variant="outline" onClick={state.reload}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            Retry
          </Button>
        )}
      </div>
    );
  }
  if (state.data === undefined) {
    return <>{emptyFallback ?? null}</>;
  }
  return <>{children(state.data)}</>;
}
