'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

type NextThemesProviderProps = React.ComponentProps<typeof NextThemesProvider>;

/**
 * Wraps `next-themes` with PromptLab defaults: class-based dark mode,
 * system fallback, suppressed hydration warning at the html level.
 */
export function ThemeProvider({ children, ...props }: NextThemesProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
