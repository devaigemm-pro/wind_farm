import { useLanguage } from '@/components/design-system';
import { statusChip } from './CampaignProgress.styles';
import type { ProgressStatus } from './progressView';

export function ProgressBar({ pct, color, thin }: { pct: number; color: string; thin?: boolean }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: thin ? 0 : 140 }}>
      <div
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{ flex: 1, height: thin ? 6 : 8, background: '#E5E7EB', borderRadius: 999, overflow: 'hidden' }}
      >
        <div style={{ width: `${v}%`, height: '100%', background: color, borderRadius: 999, transition: 'width 300ms ease' }} />
      </div>
      {!thin && (
        <span style={{ fontSize: 12, fontWeight: 600, color: '#374151', minWidth: 48, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
          {pct}%
        </span>
      )}
    </div>
  );
}

const STATUS_KEY: Record<ProgressStatus, string> = {
  completed: 'progress.statusCompleted',
  inProgress: 'progress.statusInProgress',
  notStarted: 'progress.statusNotStarted',
};

export function StatusChip({ status }: { status: ProgressStatus }) {
  const { t } = useLanguage();
  return <span style={statusChip(status)}>{t(STATUS_KEY[status])}</span>;
}
