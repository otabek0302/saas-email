'use client';

/**
 * Export format picker (TASK-101).
 *
 * Worker spec: CSV / XLSX with XLSX disabled+tooltip on Free tier
 * ("Upgrade to Pro for XLSX export").
 */
import { cn } from '@/shared/lib/utils';
import type { ExportFormat } from '../types';

interface FormatPickerProps {
 value: 'csv' | 'xlsx';
 onChange: (next: 'csv' | 'xlsx') => void;
 isPro?: boolean;
 className?: string;
}

export function FormatPicker({
 value,
 onChange,
 isPro = true,
 className,
}: FormatPickerProps) {
 return (
 <fieldset className={cn('flex flex-col gap-2', className)}>
 <legend className="text-sm font-medium text-foreground">
 Export format
 </legend>
 <div role="radiogroup" className="grid grid-cols-2 gap-3">
 <FormatTile
 format="csv"
 name="CSV"
 description="Lightweight, opens anywhere."
 checked={value === 'csv'}
 onClick={() => onChange('csv')}
 />
 <FormatTile
 format="xlsx"
 name="XLSX"
 description="Excel formatting, multiple sheets."
 checked={value === 'xlsx'}
 disabled={!isPro}
 {...(!isPro ? { tooltip: 'Upgrade to Pro for XLSX export' } : {})}
 onClick={() => {
 if (isPro) onChange('xlsx');
 }}
 />
 </div>
 </fieldset>
 );
}

interface FormatTileProps {
 format: ExportFormat;
 name: string;
 description: string;
 checked: boolean;
 disabled?: boolean;
 tooltip?: string;
 onClick: () => void;
}

function FormatTile({
 name,
 description,
 checked,
 disabled = false,
 tooltip,
 onClick,
}: FormatTileProps) {
 return (
 <button
 type="button"
 role="radio"
 aria-checked={checked}
 aria-disabled={disabled || undefined}
 title={tooltip}
 onClick={onClick}
 disabled={disabled}
 className={cn(
 'flex flex-col gap-1 rounded-lg border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
 checked && !disabled && 'border-primary ring-1 ring-primary',
 !checked && !disabled && 'hover:border-primary/40 hover:',
 disabled && 'cursor-not-allowed opacity-60',
 )}
 >
 <span className="text-sm font-semibold text-foreground">{name}</span>
 <span className="text-xs text-muted-foreground">{description}</span>
 {tooltip ? (
 <span className="mt-1 text-[10px] font-medium uppercase tracking-wide text-warning">
 {tooltip}
 </span>
 ) : null}
 </button>
 );
}
