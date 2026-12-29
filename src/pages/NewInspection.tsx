import { useState, useEffect, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Settings2, Fan, CloudSun, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/atoms';
import { InspectionConfigForm } from '@/components/organisms/InspectionConfigForm';
import { SubassetsSelectionPanel } from '@/components/organisms/SubassetsSelectionPanel';
import { WeatherMapPanel } from '@/components/organisms/WeatherMapPanel';
import {
  useWindFarmsList,
  useSubassetsForSelection,
  useWindFarmCoordinates,
  useCreateCampaignInspections,
} from '@/hooks/useNewInspection';
import { useToast } from '@/store/toastStore';
import { useLanguage } from '@/components/design-system';
import { newCampaignInspectionSchema } from '@/utils/validation';
import type { InspectionType, InspectionMethod } from '@/types';

function getDefaultCampaignName(): string {
  const now = new Date();
  return now.toLocaleString('en', { month: 'long', year: 'numeric' });
}

function getTodayISO(): string {
  return new Date().toISOString().split('T')[0]!;
}

export function NewInspection() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { t } = useLanguage();

  // ─── Data hooks ─────────────────────────────────────────────────────────
  const { data: windFarms = [], isLoading: isLoadingFarms } = useWindFarmsList();
  const createMutation = useCreateCampaignInspections();

  // ─── Form state ─────────────────────────────────────────────────────────
  const [windFarmId, setWindFarmId] = useState<string | null>(
    searchParams.get('windFarm') || null,
  );
  const [inspectionType, setInspectionType] = useState<InspectionType>('blades');
  const [inspectionMethod, setInspectionMethod] = useState<InspectionMethod>('skyvisor');
  const [scheduledDate, setScheduledDate] = useState(getTodayISO());
  const [campaignName, setCampaignName] = useState(getDefaultCampaignName());
  const [notes, setNotes] = useState('');
  const [selectedTurbineIds, setSelectedTurbineIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ─── Dependent data hooks ───────────────────────────────────────────────
  const { data: subassets = [], isLoading: isLoadingSubassets } =
    useSubassetsForSelection(windFarmId);
  const { data: coordinates, isLoading: isLoadingCoords } =
    useWindFarmCoordinates(windFarmId);

  // ─── Auto-select first wind farm if none from URL ───────────────────────
  useEffect(() => {
    if (!windFarmId && windFarms.length > 0) {
      setWindFarmId(windFarms[0]!.id);
    }
  }, [windFarms, windFarmId]);

  // ─── Auto-select all turbines when subassets load ───────────────────────
  useEffect(() => {
    if (subassets.length > 0) {
      setSelectedTurbineIds(subassets.map((s) => s.id));
    }
  }, [subassets]);

  // ─── Handlers ───────────────────────────────────────────────────────────
  const handleWindFarmChange = (id: string) => {
    setWindFarmId(id);
    setSelectedTurbineIds([]);
    setErrors({});
  };

  const handleCreate = async () => {
    setErrors({});

    const input = {
      windFarmId: windFarmId ?? '',
      campaignName: campaignName.trim(),
      inspectionType,
      inspectionMethod,
      scheduledDate,
      notes,
      selectedTurbineIds,
    };

    const result = newCampaignInspectionSchema.safeParse(input);

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as string;
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    try {
      await createMutation.mutateAsync(result.data);
      toast.success(t('toast.campaignCreated'));
      navigate(windFarmId ? `/assets-wind/${windFarmId}` : '/inspections');
    } catch (err) {
      const message = err instanceof Error ? err.message : t('toast.campaignDeleteFailed');
      toast.error(message);
    }
  };

  const isCreateDisabled =
    campaignName.trim() === '' || selectedTurbineIds.length === 0;

  // ─── Styles ─────────────────────────────────────────────────────────────
  const pageStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    fontFamily: 'var(--font-family-sans)',
    backgroundColor: 'var(--color-neutral-50)',
  };
  const headerStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-1)',
    padding: 'var(--space-4) var(--space-5)',
    backgroundColor: 'var(--color-neutral-0)',
    borderBottom: '1px solid var(--color-neutral-200)',
    flexShrink: 0,
  };
  const titleStyle: CSSProperties = {
    margin: 0,
    fontSize: 'var(--text-xl)',
    fontWeight: 700,
    color: '#111827',
    borderLeft: '4px solid #5A8F5A',
    paddingLeft: '12px',
  };
  const subtitleStyle: CSSProperties = {
    margin: 0,
    paddingLeft: '16px',
    fontSize: 'var(--text-xs)',
    color: 'var(--color-neutral-500)',
  };
  const gridStyle: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'minmax(280px, 1fr) minmax(360px, 1.4fr) minmax(320px, 1.6fr)',
    gap: 'var(--space-4)',
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    padding: 'var(--space-4) var(--space-5)',
  };
  const cardStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    backgroundColor: 'var(--color-neutral-0)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-lg)',
    boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
    overflow: 'hidden',
  };
  const cardBodyStyle: CSSProperties = {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
  };
  const footerStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 'var(--space-3)',
    padding: 'var(--space-3) var(--space-5)',
    backgroundColor: 'var(--color-neutral-0)',
    borderTop: '1px solid var(--color-neutral-200)',
    flexShrink: 0,
  };
  const selectedFarmName = windFarms.find((f) => f.id === windFarmId)?.name;

  return (
    <div style={pageStyle}>
      <div style={headerStyle}>
        <h1 style={titleStyle}>{t('page.newInspection')}</h1>
        <p style={subtitleStyle}>{t('newInspection.subtitle')}</p>
      </div>
      <div style={gridStyle}>
        {/* Left — Form */}
        <section style={cardStyle}>
          <CardHeader icon={Settings2} title={t('newInspection.configTitle')} />
          <div style={{ ...cardBodyStyle, padding: '0 var(--space-4)' }}>
            <InspectionConfigForm
              windFarms={windFarms}
              selectedWindFarmId={windFarmId}
              inspectionType={inspectionType}
              inspectionMethod={inspectionMethod}
              scheduledDate={scheduledDate}
              campaignName={campaignName}
              notes={notes}
              errors={errors}
              isLoadingFarms={isLoadingFarms}
              onWindFarmChange={handleWindFarmChange}
              onTypeChange={setInspectionType}
              onMethodChange={setInspectionMethod}
              onDateChange={setScheduledDate}
              onCampaignNameChange={setCampaignName}
              onNotesChange={setNotes}
            />
          </div>
        </section>

        {/* Center — Turbines */}
        <section style={cardStyle}>
          <CardHeader
            icon={Fan}
            title={t('newInspection.turbinesTitle')}
            badge={
              subassets.length > 0
                ? `${selectedTurbineIds.length}/${subassets.length}`
                : undefined
            }
          />
          <div style={cardBodyStyle}>
            <SubassetsSelectionPanel
              data={subassets}
              isLoading={isLoadingSubassets}
              selectedIds={selectedTurbineIds}
              onSelectionChange={setSelectedTurbineIds}
            />
          </div>
        </section>

        {/* Right — Weather Map */}
        <section style={{ ...cardStyle, minHeight: '420px' }}>
          <CardHeader icon={CloudSun} title={t('newInspection.weatherTitle')} />
          <div style={{ flex: 1, minHeight: 0 }}>
            <WeatherMapPanel
              latitude={coordinates?.latitude ?? null}
              longitude={coordinates?.longitude ?? null}
              isLoading={isLoadingCoords}
            />
          </div>
        </section>
      </div>

      {/* Footer — summary + actions */}
      <div style={footerStyle}>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-neutral-600)' }}>
          {selectedFarmName && (
            <strong style={{ color: '#111827', fontWeight: 600 }}>{selectedFarmName}</strong>
          )}
          {selectedFarmName && ' · '}
          {t('newInspection.selectedTurbines').replace('{n}', String(selectedTurbineIds.length))}
          {errors.selectedTurbineIds && (
            <span style={{ color: 'var(--color-danger-500)', marginLeft: 'var(--space-2)' }} role="alert">
              {errors.selectedTurbineIds}
            </span>
          )}
        </span>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={() => navigate(-1)} disabled={createMutation.isPending}>
            {t('newInspection.cancel')}
          </Button>
          <Button
            variant="primary"
            onClick={handleCreate}
            disabled={isCreateDisabled}
            loading={createMutation.isPending}
            style={{
              backgroundColor: isCreateDisabled ? undefined : '#5A8F5A',
              textTransform: 'uppercase',
              fontWeight: 600,
              letterSpacing: '0.5px',
            }}
          >
            {t('button.createInspection')}
          </Button>
        </div>
      </div>
    </div>
  );

}

function CardHeader({ icon: Icon, title, badge }: { icon: LucideIcon; title: string; badge?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-neutral-100)',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '8px',
          backgroundColor: 'rgba(90, 143, 90, 0.12)',
          color: '#3F6B3F',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={16} />
      </span>
      <h2 style={{ margin: 0, fontSize: 'var(--text-sm)', fontWeight: 700, color: '#111827', flex: 1 }}>
        {title}
      </h2>
      {badge && (
        <span
          style={{
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
            color: '#3F6B3F',
            backgroundColor: 'rgba(90, 143, 90, 0.10)',
            borderRadius: '12px',
            padding: '2px 10px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}
