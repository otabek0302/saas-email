'use client';

import * as React from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryProvider } from '@/shared/providers/query-provider';
import { ThemeProvider } from './theme-provider';
import { Toaster } from './toaster';

/**
 * Composes every cross-cutting client provider exactly once. Layouts should
 * wrap their children with this; root `<html>` stays a server component.
 */
export function AppShellProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        <TooltipProvider delayDuration={250}>
          {children}
          <Toaster richColors closeButton position="top-right" />
        </TooltipProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
