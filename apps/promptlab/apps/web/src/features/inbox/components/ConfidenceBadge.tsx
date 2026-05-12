/**
 * ConfidenceBadge — per-field confidence pill used in the side panel.
 *
 * Compact: just the score + a colour band. Sits next to each editable
 * field in the record-detail view so reviewers can target low-confidence
 * fields first.
 */
import { cn } from '@/shared/lib/utils';

interface ConfidenceBadgeProps {
  score: number; // 0..1
  className?: string;
}

function band(score: number): 'low' | 'medium' | 'high' {
  if (score >= 0.85) return 'high';
  if (score >= 0.65) return 'medium';
  return 'low';
}

const BAND_STYLES: Record<'low' | 'medium' | 'high', string> = {
  low: 'bg-destructive/15 text-destructive ring-destructive/30',
  medium: 'bg-warning/15 text-warning ring-warning/30',
  high: 'bg-success/15 text-success ring-success/30',
};

export function ConfidenceBadge({ score, className }: ConfidenceBadgeProps) {
  const pct = Math.round(score * 100);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ring-1',
        BAND_STYLES[band(score)],
        className,
      )}
      title={`Model confidence ${pct}%`}
    >
      {pct}%
    </span>
  );
}
