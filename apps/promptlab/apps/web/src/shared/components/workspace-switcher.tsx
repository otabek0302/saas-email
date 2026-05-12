'use client';

import * as React from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface Workspace {
  id: string;
  name: string;
}

export interface WorkspaceSwitcherProps {
  workspaces: readonly Workspace[];
  activeId?: string;
  onSelect?: (id: string) => void;
  onCreateWorkspace?: () => void;
  className?: string;
}

/**
 * Combobox-style workspace switcher for the top bar.
 */
export function WorkspaceSwitcher({
  workspaces,
  activeId,
  onSelect,
  onCreateWorkspace,
  className,
}: WorkspaceSwitcherProps) {
  const [open, setOpen] = React.useState(false);
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="Switch workspace"
          className={cn('w-[220px] justify-between', className)}
        >
          {active?.name ?? 'Select workspace'}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search workspaces..." />
          <CommandList>
            <CommandEmpty>No workspaces found.</CommandEmpty>
            <CommandGroup heading="Workspaces">
              {workspaces.map((w) => (
                <CommandItem
                  key={w.id}
                  value={w.name}
                  onSelect={() => {
                    onSelect?.(w.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      active?.id === w.id ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  {w.name}
                </CommandItem>
              ))}
            </CommandGroup>
            {onCreateWorkspace && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => {
                      onCreateWorkspace();
                      setOpen(false);
                    }}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Create workspace
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
