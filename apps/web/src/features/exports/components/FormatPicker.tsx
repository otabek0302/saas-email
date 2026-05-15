'use client';

/**
 * Export format picker (TASK-101).
 *
 * Worker spec (extended): CSV / XLSX / JSON / ZIP.
 * - Free tier sees CSV unlocked; paid formats are disabled + tooltipped
 *   ("Upgrade to Pro for <format> export").
 * - Trial / Pro / Enterprise / Custom see all 4 formats unlocked.
 */
import { cn } from '@/shared/lib/utils';
import type { ExportFormat } from '../types';

interface FormatPickerProps {
 value: ExportFormat;
 onChange: (next: ExportFormat) => void;
 isPro?: boolean;
 className?: string;
}

interface FormatOption {
 format: ExportFormat;
 name: string;
 description: string;
 paidOnly: boolean;
}

const FORMAT_OPTIONS: readonly FormatOption[] = [
 {
  format: 'csv',
  name: 'CSV',
  description: 'Lightweight, opens anywhere.',
  paidOnly: false,
 },
 {
  format: 'xlsx',
  name: 'XLSX',
  description: 'Excel formatting, multiple sheets.',
  paidOnly: true,
 },
 {
  format: 'json',
  name: 'JSON',
  description: 'Machine-readable for ERP / BI ingest.',
  paidOnly: true,
 },
 {
  format: 'zip',
  name: 'ZIP',
  description: 'Bundles records + attachment binaries.',
  paidOnly: true,
 },
] as const;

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
 {FORMAT_OPTIONS.map((opt) => {
  const disabled = opt.paidOnly && !isPro;
  return (
   <FormatTile
    key={opt.format}
    format={opt.format}
    name={opt.name}
    description={opt.description}
    checked={value === opt.format}
    disabled={disabled}
    {...(disabled
     ? { tooltip: `Upgrade to Pro for ${opt.name} export` }
     : {})}
    onClick={() => {
     if (!disabled) onChange(opt.format);
    }}
   />
  );
 })}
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
