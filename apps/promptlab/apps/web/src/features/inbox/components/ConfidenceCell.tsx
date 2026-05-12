/**
 * Column 14/14: Confidence score.
 *
 * Worker spec §4: progress bar 0-100% with color coding.
 *   ≥ 0.85 → green (high)
 *   ≥ 0.65 → amber (medium)
 *   <  0.65 → red (low)
 *
 * We average per-field confidences to a row score (no behavioural promise
 * on a specific aggregation rule; surfaced as ConfidenceBadge for the
 * record-detail view which shows per-field breakdown).
 */
import { cn } from '@/shared/lib/utils';

interface ConfidenceCellProps {
  confidence: Record<string, number>;
}

function average(confidence: Record<string, number>): number {
  const values = Object.values(confidence);
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function band(score: number): 'low' | 'medium' | 'high' {
  if (score >= 0.85) return 'high';
  if (score >= 0.65) return 'medium';
  return 'low';
}

const BAND_STYLES: Record<'low' | 'medium' | 'high', { bar: string; text: string }> = {
  low: { bar: 'bg-destructive', text: 'text-destructive' },
  medium: { bar: 'bg-warning', text: 'text-warning' },
  high: { bar: 'bg-success', text: 'text-success' },
};

export function ConfidenceCell({ confidence }: ConfidenceCellProps) {
  const score = average(confidence);
  const pct = Math.round(score * 100);
  const styles = BAND_STYLES[band(score)];

  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      <div
        className="flex w-32 items-center gap-2"
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Confidence ${pct} percent`}
      >
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full transition-all', styles.bar)}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={cn('w-9 text-right text-xs font-medium tabular-nums', styles.text)}>
          {pct}%
        </span>
      </div>
    </td>
  );
}
