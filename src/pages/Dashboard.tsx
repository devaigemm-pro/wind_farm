import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wind, Fan, AlertTriangle, Wrench, Layers, FileText, type LucideIcon } from 'lucide-react';
import './Dashboard.css';
import type { DashboardFilters } from '@/services/dashboard.service';
import {
  useInspectionPipeline,
  useDefectsSpread,
  useInspectionOperations,
  useSubassetsStatus,
  useDashboardKpis,
} from '@/hooks/useDashboard';
import { useOngoingCampaigns } from '@/hooks/useOngoingInspections';
import { CAMPAIGN_STATUS_COLUMNS, type OngoingCampaignKind } from '@/services/ongoingCampaigns.service';
import { useDashboardFilters } from '@/hooks/useDashboardFilters';
import { ChartCard } from '@/components/organisms/ChartCard';
import {
  InspectionPipelineChart,
  DefectsSpreadChart,
  InspectionOperationsChart,
  SubassetsStatusChart,
  CampaignStatusChart,
  OpenDefectsSeverityChart,
  RepairStatusChart,
} from '@/components/organisms/charts';
import { FilterSelect } from '@/components/atoms/FilterSelect';
import { useLanguage } from '@/components/design-system';

export default function Dashboard() {
  const { t } = useLanguage();
  const { data: filterOptions } = useDashboardFilters();

  const TYPE_OPTIONS = [
    { label: t('dashboard.allTypes'), value: '' },
    { label: t('dashboard.blades'), value: 'blades' },
    { label: t('dashboard.tower'), value: 'tower' },
    { label: t('dashboard.nacelle'), value: 'nacelle' },
  ];

  const SEVERITY_OPTIONS = [
    { label: t('dashboard.allSeverities'), value: '' },
    { label: `${t('dashboard.severity')} 1`, value: '1' },
    { label: `${t('dashboard.severity')} 2`, value: '2' },
    { label: `${t('dashboard.severity')} 3`, value: '3' },
    { label: `${t('dashboard.severity')} 4`, value: '4' },
    { label: `${t('dashboard.severity')} 5`, value: '5' },
  ];

  const FARM_OPTIONS = filterOptions?.farmOptions ?? [{ label: t('dashboard.allFarms'), value: '' }];
  const MODEL_OPTIONS = filterOptions?.modelOptions ?? [{ label: t('dashboard.allModels'), value: '' }];

  // ─── Inspection Pipeline filters (Type only) ────────────────────────
  const [pipelineType, setPipelineType] = useState('');
  const pipelineFilters: DashboardFilters | undefined = pipelineType
    ? { types: [pipelineType] }
    : undefined;

  // ─── Defects Spread filters (Type, Farm, Model, Severity) ───────────
  const [defectsType, setDefectsType] = useState('');
  const [defectsFarm, setDefectsFarm] = useState('');
  const [defectsModel, setDefectsModel] = useState('');
  const [defectsSeverity, setDefectsSeverity] = useState('');
  const defectsFilters: DashboardFilters | undefined =
    defectsType || defectsFarm || defectsModel || defectsSeverity
      ? {
          types: defectsType ? [defectsType] : undefined,
          farms: defectsFarm ? [defectsFarm] : undefined,
          models: defectsModel ? [defectsModel] : undefined,
          severity: defectsSeverity ? Number(defectsSeverity) : undefined,
        }
      : undefined;

  // ─── Inspection Operations filters (Type, Farm) ─────────────────────
  const [opsType, setOpsType] = useState('');
  const [opsFarm, setOpsFarm] = useState('');
  const opsFilters: DashboardFilters | undefined =
    opsType || opsFarm
      ? {
          types: opsType ? [opsType] : undefined,
          farms: opsFarm ? [opsFarm] : undefined,
        }
      : undefined;

  // ─── Subassets Status filters (Type only) ───────────────────────────
  const [subassetType, setSubassetType] = useState('');
  const subassetFilters: DashboardFilters | undefined = subassetType
    ? { types: [subassetType] }
    : undefined;

  // ─── Data hooks ─────────────────────────────────────────────────────
  const pipeline = useInspectionPipeline(pipelineFilters);
  const defects = useDefectsSpread(defectsFilters);
  const operations = useInspectionOperations(opsFilters);
  const subassets = useSubassetsStatus(subassetFilters);
  const kpis = useDashboardKpis();
  const campaigns = useOngoingCampaigns();
  const navigate = useNavigate();

  // Campaigns per kind and status (same source as /inspections/ongoing).
  const campaignRows = useMemo(() => {
    const board = campaigns.data;
    if (!board) return [];
    const kinds: { kind: OngoingCampaignKind; label: string }[] = [
      { kind: 'repair', label: t('ongoing.kindRepair') },
      { kind: 'cleaning', label: t('ongoing.kindCleaning') },
      { kind: 'hoist', label: t('ongoing.kindHoist') },
    ];
    return kinds.map(({ kind, label }) => {
      const [open, inProgress, done] = CAMPAIGN_STATUS_COLUMNS[kind].map((status) =>
        (board[kind][status] ?? []).reduce((sum, g) => sum + g.items.length, 0),
      );
      return { kind: label, open: open ?? 0, inProgress: inProgress ?? 0, done: done ?? 0 };
    });
  }, [campaigns.data, t]);
  const activeCampaigns = campaignRows.reduce((s, r) => s + r.open + r.inProgress, 0);
  const repairsInProgress = kpis.data?.repairsByStatus.find((r) => r.status === 'in_progress')?.count ?? 0;
  const repairsDone = kpis.data?.repairsByStatus.find((r) => r.status === 'completed')?.count ?? 0;
  const powerMw = (kpis.data?.totalPowerKw ?? 0) / 1000;

  const kpiCards: {
    icon: LucideIcon;
    label: string;
    value: string;
    sub?: string;
    tone?: 'danger';
    to?: string;
  }[] = [
    {
      icon: Wind,
      label: t('dashboard.kpiFarms'),
      value: String(kpis.data?.windFarms ?? 0),
      sub: `${powerMw.toLocaleString('es-CL', { maximumFractionDigits: 1 })} MW`,
      to: '/assets-wind',
    },
    { icon: Fan, label: t('dashboard.kpiTurbines'), value: String(kpis.data?.turbines ?? 0), to: '/assets-wind' },
    {
      icon: AlertTriangle,
      label: t('dashboard.openDefects'),
      value: String(kpis.data?.openDefects ?? 0),
      sub: t('dashboard.kpiCritical').replace('{n}', String(kpis.data?.criticalOpenDefects ?? 0)),
      tone: (kpis.data?.criticalOpenDefects ?? 0) > 0 ? 'danger' : undefined,
    },
    {
      icon: Wrench,
      label: t('dashboard.kpiRepairs'),
      value: String(repairsInProgress),
      sub: t('dashboard.kpiRepairsDone').replace('{n}', String(repairsDone)),
    },
    {
      icon: Layers,
      label: t('dashboard.kpiActiveCampaigns'),
      value: String(activeCampaigns),
      to: '/inspections/ongoing',
    },
    { icon: FileText, label: t('dashboard.kpiReports'), value: String(kpis.data?.reports ?? 0), to: '/inspections/reports' },
  ];

  // ─── Filter slots per chart ─────────────────────────────────────────

  const pipelineFilterSlot = (
    <FilterSelect
      label={t('dashboard.filterTypes')}
      value={pipelineType}
      options={TYPE_OPTIONS}
      onChange={setPipelineType}
    />
  );

  const defectsFilterSlot = (
    <>
      <FilterSelect
        label={t('dashboard.filterTypes')}
        value={defectsType}
        options={TYPE_OPTIONS}
        onChange={setDefectsType}
      />
      <FilterSelect
        label={t('dashboard.filterFarms')}
        value={defectsFarm}
        options={FARM_OPTIONS}
        onChange={setDefectsFarm}
      />
      <FilterSelect
        label={t('dashboard.filterModels')}
        value={defectsModel}
        options={MODEL_OPTIONS}
        onChange={setDefectsModel}
      />
      <FilterSelect
        label={t('dashboard.filterSeverity')}
        value={defectsSeverity}
        options={SEVERITY_OPTIONS}
        onChange={setDefectsSeverity}
      />
    </>
  );

  const opsFilterSlot = (
    <>
      <FilterSelect
        label={t('dashboard.filterTypes')}
        value={opsType}
        options={TYPE_OPTIONS}
        onChange={setOpsType}
      />
      <FilterSelect
        label={t('dashboard.filterFarms')}
        value={opsFarm}
        options={FARM_OPTIONS}
        onChange={setOpsFarm}
      />
    </>
  );

  const subassetFilterSlot = (
    <FilterSelect
      label={t('dashboard.filterTypes')}
      value={subassetType}
      options={TYPE_OPTIONS}
      onChange={setSubassetType}
    />
  );

  return (
    <div className="dashboard-page">
      {/* Header row */}
      <div className="dashboard-header">
        <div>
          <h1 className="dashboard-title">{t('page.dashboard')}</h1>
          <p className="dashboard-subtitle">{t('dashboard.subtitle')}</p>
        </div>
      </div>

      {/* KPI strip */}
      <div className="dashboard-kpis">
        {kpiCards.map((k) => (
          <button
            key={k.label}
            type="button"
            className={`kpi-card${k.to ? ' kpi-card--link' : ''}`}
            onClick={k.to ? () => navigate(k.to!) : undefined}
            disabled={!k.to}
          >
            <span className={`kpi-card__icon${k.tone === 'danger' ? ' kpi-card__icon--danger' : ''}`}>
              <k.icon size={18} />
            </span>
            <span className="kpi-card__text">
              <span className="kpi-card__value">{kpis.isLoading || (k.icon === Layers && campaigns.isLoading) ? '…' : k.value}</span>
              <span className="kpi-card__label">{k.label}</span>
              {k.sub && !kpis.isLoading && (
                <span className={`kpi-card__sub${k.tone === 'danger' ? ' kpi-card__sub--danger' : ''}`}>{k.sub}</span>
              )}
            </span>
          </button>
        ))}
      </div>

      {/* Top row: pipeline (smaller) + defects spread (larger) */}
      <div className="dashboard-grid dashboard-grid--top">
        <ChartCard
          title={t('dashboard.chartPipeline')}
          isLoading={pipeline.isLoading}
          isError={pipeline.isError}
          isEmpty={!pipeline.data || pipeline.data.length === 0}
          filterSlot={pipelineFilterSlot}
        >
          {pipeline.data && <InspectionPipelineChart data={pipeline.data} />}
        </ChartCard>

        <ChartCard
          title={t('dashboard.chartDefects')}
          isLoading={defects.isLoading}
          isError={defects.isError}
          isEmpty={!defects.data || defects.data.length === 0}
          filterSlot={defectsFilterSlot}
          className="dashboard-card--wide"
        >
          {defects.data && <DefectsSpreadChart data={defects.data} />}
        </ChartCard>
      </div>

      {/* Middle row: operational status of campaigns, open defects, repairs */}
      <div className="dashboard-grid dashboard-grid--three">
        <ChartCard
          title={t('dashboard.chartCampaigns')}
          subtitle={t('dashboard.chartCampaignsHint')}
          isLoading={campaigns.isLoading}
          isError={campaigns.isError}
          isEmpty={campaignRows.every((r) => r.open + r.inProgress + r.done === 0)}
        >
          <CampaignStatusChart data={campaignRows} />
        </ChartCard>
        <ChartCard
          title={t('dashboard.chartOpenDefects')}
          subtitle={t('dashboard.chartOpenDefectsHint')}
          isLoading={kpis.isLoading}
          isError={kpis.isError}
          isEmpty={!kpis.data || kpis.data.openDefects === 0}
        >
          {kpis.data && <OpenDefectsSeverityChart data={kpis.data.openBySeverity} />}
        </ChartCard>
        <ChartCard
          title={t('dashboard.chartRepairs')}
          subtitle={t('dashboard.chartRepairsHint')}
          isLoading={kpis.isLoading}
          isError={kpis.isError}
          isEmpty={!kpis.data || kpis.data.repairsByStatus.length === 0}
        >
          {kpis.data && <RepairStatusChart data={kpis.data.repairsByStatus} />}
        </ChartCard>
      </div>

      {/* Bottom row: operations (larger) + subassets status (smaller) */}
      <div className="dashboard-grid dashboard-grid--bottom">
        <ChartCard
          title={t('dashboard.chartOperations')}
          isLoading={operations.isLoading}
          isError={operations.isError}
          isEmpty={!operations.data || operations.data.length === 0}
          filterSlot={opsFilterSlot}
          className="dashboard-card--wide"
        >
          {operations.data && <InspectionOperationsChart data={operations.data} />}
        </ChartCard>

        <ChartCard
          title={t('dashboard.chartSubassets')}
          isLoading={subassets.isLoading}
          isError={subassets.isError}
          isEmpty={!subassets.data || subassets.data.length === 0}
          filterSlot={subassetFilterSlot}
        >
          {subassets.data && <SubassetsStatusChart data={subassets.data} />}
        </ChartCard>
      </div>
    </div>
  );
}
