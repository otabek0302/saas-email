'use client';

/**
 * ExtractedRow — single record row.
 *
 * Composes the 14 column cells in fixed canonical order
 * (worker spec §4 hard contract). Click opens the side panel;
 * checkbox toggles bulk selection. Animates a brief flash when
 * the row is newly arrived via WebSocket.
 */
import { useEffect } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/shared/lib/utils';
import type { ExtractedRecord } from '../types';
import { StatusCell } from './StatusCell';
import { DateReceivedCell } from './DateReceivedCell';
import { SupplierCell } from './SupplierCell';
import { ProductSkuCell } from './ProductSkuCell';
import { QuantityCell } from './QuantityCell';
import { UnitPriceCell } from './UnitPriceCell';
import { TotalCell } from './TotalCell';
import { CurrencyCell } from './CurrencyCell';
import { DeliveryTypeCell } from './DeliveryTypeCell';
import { LeadTimeCell } from './LeadTimeCell';
import { PaymentTermsCell } from './PaymentTermsCell';
import { PaymentMethodCell } from './PaymentMethodCell';
import { AttachmentsCell } from './AttachmentsCell';
import { ConfidenceCell } from './ConfidenceCell';

interface ExtractedRowProps {
  record: ExtractedRecord;
  selected: boolean;
  flashing: boolean;
  rowIndex: number;
  onToggleSelect: (id: string) => void;
  onOpen: (id: string) => void;
  onClearFlash: (id: string) => void;
}

export function ExtractedRow({
  record,
  selected,
  flashing,
  rowIndex,
  onToggleSelect,
  onOpen,
  onClearFlash,
}: ExtractedRowProps) {
  // Auto-clear flash after the animation completes.
  useEffect(() => {
    if (!flashing) return;
    const t = setTimeout(() => onClearFlash(record.id), 2500);
    return () => clearTimeout(t);
  }, [flashing, record.id, onClearFlash]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTableRowElement>) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(record.id);
    }
  }

  return (
    <tr
      role="row"
      aria-rowindex={rowIndex + 1}
      tabIndex={0}
      data-state={selected ? 'selected' : undefined}
      onClick={() => onOpen(record.id)}
      onKeyDown={handleKeyDown}
      className={cn(
        'cursor-pointer border-b border-border outline-none transition-colors',
        'hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
        selected && 'bg-primary/5',
        flashing && 'animate-pulse bg-accent/10',
      )}
    >
      <td
        role="gridcell"
        className="w-10 px-3 py-2 align-middle"
        onClick={(e) => e.stopPropagation()}
      >
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(record.id)}
          aria-label={`Select record ${record.id}`}
        />
      </td>
      <StatusCell status={record.status} />
      <DateReceivedCell iso={record.date_received} />
      <SupplierCell supplier={record.supplier} />
      <ProductSkuCell value={record.product_or_sku} />
      <QuantityCell quantity={record.quantity} />
      <UnitPriceCell unitPrice={record.unit_price} currency={record.currency} />
      <TotalCell total={record.total} currency={record.currency} />
      <CurrencyCell currency={record.currency} />
      <DeliveryTypeCell incoterm={record.delivery_type} />
      <LeadTimeCell leadTime={record.lead_time} />
      <PaymentTermsCell terms={record.payment_terms} />
      <PaymentMethodCell method={record.payment_method} />
      <AttachmentsCell
        count={record.attachments?.length ?? 0}
        onExpand={() => onOpen(record.id)}
      />
      <ConfidenceCell confidence={record.confidence} />
    </tr>
  );
}
