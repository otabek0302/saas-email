'use client';

/**
 * Data-type checkbox group for the RuleBuilder.
 *
 * The "body" data type has a separate GDPR consent click: selecting it
 * inserts a confirm step that toggles `bodyConsent`. Without consent we
 * refuse to add it to the rule's `dataTypes`.
 */
import * as React from 'react';
import { ShieldAlert } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DATA_TYPE_DESCRIPTIONS,
  DATA_TYPE_LABELS,
  dataTypeEnum,
  type DataType,
} from '../types';

export interface RuleDataTypeCheckboxesProps {
  selected: DataType[];
  bodyConsent: boolean;
  onChangeSelected: (next: DataType[]) => void;
  onChangeBodyConsent: (next: boolean) => void;
}

export function RuleDataTypeCheckboxes({
  selected,
  bodyConsent,
  onChangeSelected,
  onChangeBodyConsent,
}: RuleDataTypeCheckboxesProps) {
  const all = dataTypeEnum.options;

  const toggle = (dt: DataType, next: boolean) => {
    if (dt === 'body') {
      if (next && !bodyConsent) {
        // Defer addition until consent is granted below.
        return;
      }
      if (!next) {
        // Drop body — also drop consent so future re-checks re-prompt.
        onChangeBodyConsent(false);
      }
    }
    const set = new Set(selected);
    if (next) set.add(dt);
    else set.delete(dt);
    onChangeSelected(Array.from(set));
  };

  const handleBodyConsent = (next: boolean) => {
    onChangeBodyConsent(next);
    if (!next) {
      // Withdrawing consent must remove body from the selection.
      const set = new Set(selected);
      set.delete('body');
      onChangeSelected(Array.from(set));
    } else {
      // Granting consent auto-adds body to the selection — saves a click.
      if (!selected.includes('body')) {
        onChangeSelected([...selected, 'body']);
      }
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {all.map((dt) => {
          const isChecked = selected.includes(dt);
          const isBody = dt === 'body';
          const disabledByConsent = isBody && !bodyConsent;
          return (
            <label
              key={dt}
              htmlFor={`data-type-${dt}`}
              className="flex cursor-pointer items-start gap-3 rounded-md border border-border/60 bg-background p-3 transition-colors hover:bg-muted/40"
            >
              <Checkbox
                id={`data-type-${dt}`}
                checked={isChecked}
                disabled={disabledByConsent}
                onCheckedChange={(value) => toggle(dt, value === true)}
                aria-describedby={`data-type-desc-${dt}`}
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {DATA_TYPE_LABELS[dt]}
                </span>
                <span
                  id={`data-type-desc-${dt}`}
                  className="text-xs text-muted-foreground"
                >
                  {DATA_TYPE_DESCRIPTIONS[dt]}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <div className="rounded-md border border-warning/40 bg-warning/5 p-3">
        <label
          htmlFor="body-consent"
          className="flex cursor-pointer items-start gap-3"
        >
          <Checkbox
            id="body-consent"
            checked={bodyConsent}
            onCheckedChange={(value) => handleBodyConsent(value === true)}
          />
          <span className="flex flex-col gap-1">
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              <ShieldAlert className="h-4 w-4 text-warning" aria-hidden />
              I consent to parsing email body content
            </span>
            <span className="text-xs text-muted-foreground">
              Body parsing reads the full message text — not just metadata.
              We store extracted fields only; raw bodies stay encrypted.
              Consent required by GDPR before "body" can be extracted.
            </span>
          </span>
        </label>
      </div>
    </div>
  );
}
