'use client';

/**
 * EditableField — label + inline editable value + confidence badge.
 *
 * Pattern used across the side panel record-detail form. Pure controlled
 * component — parent owns the state; we surface change + save callbacks.
 * Save is debounced upstream (or invoked on blur).
 */
import { useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/components/ui/input';
import { ConfidenceBadge } from './ConfidenceBadge';

interface EditableFieldProps {
  label: string;
  value: string | number | null;
  confidence?: number;
  onChange: (next: string) => void;
  type?: 'text' | 'number' | 'date';
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function EditableField({
  label,
  value,
  confidence,
  onChange,
  type = 'text',
  placeholder,
  disabled = false,
  className,
}: EditableFieldProps) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));

  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {confidence != null && <ConfidenceBadge score={confidence} />}
      </span>
      <Input
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== (value == null ? '' : String(value))) onChange(draft);
        }}
        placeholder={placeholder}
        disabled={disabled}
        className="h-9"
      />
    </label>
  );
}
