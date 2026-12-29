import { Skeleton } from '@/components/atoms/Skeleton';
import { useLanguage } from '@/components/design-system';
import * as s from './CampaignProgress.styles';

/** Placeholder with the shape of the screen while the progress data loads. */
export function ProgressSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-busy="true" aria-label={t('general.loading')}>
      <div style={s.summaryGrid}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ ...s.summaryCard, cursor: 'default' }}>
            <Skeleton variant="text" width="55%" height={14} />
            <Skeleton variant="text" width="35%" height={28} />
            <Skeleton variant="rect" height={6} borderRadius="999px" />
            <Skeleton variant="text" width="70%" height={12} />
          </div>
        ))}
      </div>
      <Skeleton variant="text" width={180} height={20} />
      <div className="dashboard-grid dashboard-grid--bottom" style={{ marginTop: 16 }}>
        <div className="chart-card">
          <Skeleton variant="text" width="40%" height={14} />
          <Skeleton variant="rect" height={240} />
        </div>
        <div className="chart-card">
          <Skeleton variant="text" width="50%" height={14} />
          <Skeleton variant="rect" height={240} />
        </div>
      </div>
      <div style={{ ...s.tableCard, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} variant="text" height={16} />
        ))}
      </div>
    </div>
  );
}
