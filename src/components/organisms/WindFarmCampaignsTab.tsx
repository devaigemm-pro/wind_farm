import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Wrench, Droplets, Link2, Plus, ChevronDown, X } from 'lucide-react';
import { Skeleton } from '@/components/atoms';
import { useLanguage } from '@/components/design-system';
import { CampaignAccordion } from './CampaignAccordion';
import { NewCleaningCampaignModal } from './NewCleaningCampaignModal';
import { NewHoistCertificationModal } from './NewHoistCertificationModal';
import { NewRepairCampaignModal } from './NewRepairCampaignModal';
import { useCampaignProgress } from '@/hooks/useCampaignProgress';
import { dayKey, progressAt, type ProgressKind, type ProgressUnit } from '@/services/campaignProgress.service';
import type { Campaign } from '@/types';

export type CampaignTabType = 'inspection' | 'repair' | 'cleaning' | 'hoist_certification';

const TYPE_ORDER: CampaignTabType[] = ['inspection', 'repair', 'cleaning', 'hoist_certification'];

/** Matte colour per type. */
const TYPE_COLOR: Record<CampaignTabType, string> = {
  inspection: '#4f6d8f',
  repair: '#c98a4b',
  cleaning: '#5a8f8a',
  hoist_certification: '#8a6fa0',
};
const TYPE_ICON = { inspection: Search, repair: Wrench, cleaning: Droplets, hoist_certification: Link2 } as const;
const TYPE_LABEL_KEY: Record<CampaignTabType, string> = {
  inspection: 'campaign.typeInspection',
  repair: 'campaign.typeRepair',
  cleaning: 'campaign.typeCleaning',
  hoist_certification: 'campaign.typeHoistCertification',
};
const PROGRESS_KIND: Partial<Record<CampaignTabType, ProgressKind>> = {
  repair: 'repair',
  cleaning: 'cleaning',
  hoist_certification: 'hoist',
};

const CLOSED_STATUSES = ['repair_done', 'cleaning_done', 'hoist_done', 'completed', 'approved'];

/** Campaigns of a wind farm that belong to each tab type (same rules as CampaignsPanel). */
export function groupCampaignsByType(campaigns: Campaign[]): Record<CampaignTabType, Campaign[]> {
  return {
    inspection: campaigns.filter((c) => (c.type ?? 'inspection') === 'inspection'),
    repair: campaigns.filter((c) => c.type === 'repair'),
    cleaning: campaigns.filter((c) => c.type === 'cleaning'),
    hoist_certification: campaigns.filter(
      (c) => c.type === 'hoist_certification_group' || (c.type === 'hoist_certification' && !c.parentCampaignId),
    ),
  };
}

export interface WindFarmCampaignsTabProps {
  campaigns: Campaign[];
  isLoading: boolean;
  windFarmId: string;
  canCreate: boolean;
  onViewResults: (campaignId: string) => void;
  onSubassetClick?: (subassetName: string) => void;
  onInspectionClick?: (inspectionId: string, status: string, campaignId: string | null, turbineId?: string | null, stage?: string) => void;
  onEditCampaign?: (campaign: Campaign) => void;
  onDeleteCampaign?: (campaignId: string) => void;
  filterBySubasset?: string | null;
  onClearFilter?: () => void;
}

export function WindFarmCampaignsTab({
  campaigns, isLoading, windFarmId, canCreate, onViewResults, onSubassetClick, onInspectionClick,
  onEditCampaign, onDeleteCampaign, filterBySubasset, onClearFilter,
}: WindFarmCampaignsTabProps) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<CampaignTabType>('inspection');
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<'repair' | 'cleaning' | 'hoist_certification' | null>(null);

  const byType = useMemo(() => groupCampaignsByType(campaigns), [campaigns]);
  const { data: progress } = useCampaignProgress(windFarmId);

  const typeProgress = (type: CampaignTabType): number | null => {
    const kind = PROGRESS_KIND[type];
    if (!kind || !progress) return null;
    const units: ProgressUnit[] = progress[kind].flatMap((c) => c.units);
    if (units.length === 0) return null;
    return Math.round(progressAt(units, dayKey(new Date())));
  };

  const create = (type: CampaignTabType) => {
    setMenuOpen(false);
    if (type === 'inspection') navigate(`/inspections/new?windFarm=${windFarmId}`);
    else setModal(type);
  };

  const list = byType[selected];
  const color = TYPE_COLOR[selected];

  return (
    <div style={wrapStyle}>
      <div style={barStyle}>
        <h2 style={h2Style}>{t('campaignCards.title')}</h2>
        {canCreate && (
          <div style={{ position: 'relative' }}>
            <button type="button" style={newBtnStyle} onClick={() => setMenuOpen((o) => !o)}>
              <Plus size={14} /> {t('campaignCards.newCampaign')} <ChevronDown size={14} />
            </button>
            {menuOpen && (
              <div style={menuStyle}>
                {TYPE_ORDER.map((type) => {
                  const Icon = TYPE_ICON[type];
                  return (
                    <button key={type} type="button" style={menuItemStyle} onClick={() => create(type)}>
                      <Icon size={16} color={TYPE_COLOR[type]} /> {t(TYPE_LABEL_KEY[type])}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div style={cardsStyle}>
        {TYPE_ORDER.map((type) => {
          const items = byType[type];
          const total = items.length;
          const open = items.filter((c) => !CLOSED_STATUSES.includes(c.status ?? '')).length;
          const pct = typeProgress(type);
          const last = items.reduce<string>((m, c) => (c.createdAt > m ? c.createdAt : m), '');
          const k = TYPE_COLOR[type];
          const Icon = TYPE_ICON[type];
          const isEmpty = total === 0;
          return (
            <div
              key={type}
              role="button"
              tabIndex={0}
              onClick={() => setSelected(type)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelected(type); }}
              style={{
                ...cardStyle,
                borderTop: `4px ${isEmpty ? 'dashed' : 'solid'} ${k}`,
                opacity: isEmpty ? 0.55 : 1,
                outline: selected === type ? `2px solid ${k}` : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ ...iconBoxStyle, color: k, background: `color-mix(in srgb, ${k} 15%, white)` }}>
                  <Icon size={19} />
                </div>
                <div style={{ fontWeight: 600 }}>{t(TYPE_LABEL_KEY[type])}</div>
              </div>
              <div style={bigStyle}>
                {total}
                <small style={smallStyle}>{t('campaignCards.campaigns')}</small>
              </div>
              <div style={chipsStyle}>
                {isEmpty ? (
                  <span style={chipStyle}>{t('campaignCards.none')}</span>
                ) : (
                  <>
                    <span style={{ ...chipStyle, background: '#fdf1de', color: '#8a5a14' }}>{open} {t('campaignCards.inProgress')}</span>
                    <span style={{ ...chipStyle, background: '#e8f3ec', color: '#2f6b45' }}>{total - open} {t('campaignCards.closed')}</span>
                  </>
                )}
              </div>
              {isEmpty ? (
                canCreate && (
                  <div
                    style={{ color: k, fontWeight: 600, fontSize: 13, marginTop: 12 }}
                    onClick={(e) => { e.stopPropagation(); setSelected(type); create(type); }}
                  >
                    {t('campaignCards.createFirst')}
                  </div>
                )
              ) : (
                <>
                  {pct !== null && (
                    <div style={progTrackStyle}><i style={{ display: 'block', height: '100%', width: `${pct}%`, background: k }} /></div>
                  )}
                  <div style={metaStyle}>
                    <span>{pct !== null ? `${t('campaignCards.progress')} ${pct}%` : ''}</span>
                    <span>{t('campaignCards.last')}: {last ? new Date(last).toLocaleDateString() : '—'}</span>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div style={panelStyle}>
        <div style={panelHeadStyle}>
          <b style={{ fontSize: 15, color }}>{t(TYPE_LABEL_KEY[selected])} · {list.length} {t('campaignCards.campaigns')}</b>
          {filterBySubasset && (
            <span style={filterBadgeStyle}>
              {t('campaigns.filteredBy')}: <strong>{filterBySubasset}</strong>
              <button type="button" style={clearBtnStyle} onClick={onClearFilter} title={t('campaigns.clearFilter')}>
                <X size={14} />
              </button>
            </span>
          )}
        </div>
        <div style={{ padding: 'var(--space-3)' }}>
          {isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rect" height="48px" />)}
            </div>
          ) : list.length === 0 ? (
            <div style={emptyBoxStyle}>
              <p style={{ margin: 0 }}>{t('campaignCards.emptyType')}</p>
              {canCreate && (
                <button type="button" style={{ ...newBtnStyle, marginTop: 16 }} onClick={() => create(selected)}>
                  <Plus size={14} /> {t('campaignCards.createType')}
                </button>
              )}
            </div>
          ) : (
            list.map((campaign) => (
              <CampaignAccordion
                key={campaign.id}
                campaign={campaign}
                onViewResults={onViewResults}
                onSubassetClick={onSubassetClick}
                onInspectionClick={onInspectionClick}
                onEdit={onEditCampaign}
                onDelete={onDeleteCampaign}
                filterBySubasset={filterBySubasset}
              />
            ))
          )}
        </div>
      </div>

      {modal === 'cleaning' && <NewCleaningCampaignModal windFarmId={windFarmId} isOpen onClose={() => setModal(null)} />}
      {modal === 'repair' && <NewRepairCampaignModal windFarmId={windFarmId} isOpen onClose={() => setModal(null)} />}
      {modal === 'hoist_certification' && <NewHoistCertificationModal windFarmId={windFarmId} isOpen onClose={() => setModal(null)} />}
    </div>
  );
}

const wrapStyle: React.CSSProperties = { flex: 1, overflowY: 'auto', padding: 'var(--space-4)' };
const barStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 };
const h2Style: React.CSSProperties = { margin: 0, fontSize: 'var(--text-lg)', fontWeight: 700, color: 'var(--color-neutral-900)' };
const newBtnStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: '#5A8F5A', color: '#fff',
  border: 'none', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', fontWeight: 600, cursor: 'pointer',
  fontFamily: 'var(--font-family-sans)',
};
const menuStyle: React.CSSProperties = {
  position: 'absolute', right: 0, top: 40, background: 'var(--color-neutral-0)', border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-md)', minWidth: 240, zIndex: 20, overflow: 'hidden',
};
const menuItemStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '10px 14px',
  background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--text-sm)', fontWeight: 500,
  fontFamily: 'var(--font-family-sans)',
};
const cardsStyle: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14, marginBottom: 22 };
const cardStyle: React.CSSProperties = {
  background: 'var(--color-neutral-0)', border: '1px solid var(--color-neutral-200)', borderRadius: 12, padding: 16, cursor: 'pointer',
};
const iconBoxStyle: React.CSSProperties = { width: 38, height: 38, borderRadius: 10, display: 'grid', placeItems: 'center' };
const bigStyle: React.CSSProperties = { fontSize: 32, fontWeight: 700, margin: '10px 0 0', lineHeight: 1 };
const smallStyle: React.CSSProperties = { fontSize: 13, color: 'var(--color-neutral-500)', fontWeight: 500, marginLeft: 6 };
const chipsStyle: React.CSSProperties = { display: 'flex', gap: 6, margin: '10px 0', flexWrap: 'wrap' };
const chipStyle: React.CSSProperties = { fontSize: 12, borderRadius: 10, padding: '2px 8px', background: '#f1f3f5', color: '#444' };
const progTrackStyle: React.CSSProperties = { height: 6, background: '#eceff1', borderRadius: 4, overflow: 'hidden' };
const metaStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', color: 'var(--color-neutral-500)', fontSize: 12, marginTop: 6 };
const panelStyle: React.CSSProperties = { background: 'var(--color-neutral-0)', border: '1px solid var(--color-neutral-200)', borderRadius: 12 };
const panelHeadStyle: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--color-neutral-200)',
};
const emptyBoxStyle: React.CSSProperties = { padding: 40, textAlign: 'center', color: 'var(--color-neutral-500)', fontSize: 'var(--text-sm)' };
const filterBadgeStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 8, padding: '2px 12px', fontSize: 'var(--text-xs)',
  background: 'var(--color-primary-50)', border: '1px solid var(--color-primary-200)', borderRadius: 9999, color: 'var(--color-primary-700)',
};
const clearBtnStyle: React.CSSProperties = { display: 'flex', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary-600)', padding: 2 };
