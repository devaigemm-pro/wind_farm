import { useState, useCallback, useRef } from 'react';
import { Upload, UploadCloud, Download, Loader2, Wind } from 'lucide-react';
import { Button } from '@/components/atoms';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import { useWindFarms } from '@/hooks/useWindFarms';
import { useImportTurbines } from '@/hooks/useImportTurbines';
import { downloadTurbineTemplate } from '@/services/turbine-import.service';
import { cardBodyStyle, cardStyle, dropIconStyle, dropZoneStyle, hintStyle, primaryBtnStyle, selectStyle, sideColStyle, tableContainerStyle, twoColStyle } from './styles';
import { CardHeader, StepField } from './Cards';

export function TurbinesTab() {
  const { t } = useLanguage();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTurbines = useImportTurbines();

  // Import target: only the wind farm (turbines + blades come from the file).
  const [windFarmId, setWindFarmId] = useState('');
  const { data: windFarms } = useWindFarms();

  const handleImportClick = useCallback(() => {
    if (!windFarmId) {
      toast.warning(t('uploads.pickFarmFirst'));
      return;
    }
    fileInputRef.current?.click();
  }, [windFarmId, toast, t]);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!windFarmId) {
        toast.warning(t('uploads.pickFarmFirst'));
        return;
      }

      try {
        const result = await importTurbines.mutateAsync({ file, windFarmId });
        if (result.failed === 0) {
          toast.success(
            t('uploads.turbinesImportSuccess').replace('{created}', String(result.created)),
          );
        } else {
          // Show the count AND the real reason of the first failure so the
          // user understands WHY (e.g. an RLS/role error) instead of just
          // seeing "X failed". result.errors[0] carries the Supabase message.
          const base = t('uploads.turbinesImportPartial')
            .replace('{created}', String(result.created))
            .replace('{failed}', String(result.failed));
          const reason = result.errors[0];
          toast.warning(reason ? `${base} — ${reason}` : base);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('uploads.turbinesImportFailed'));
      }
    },
    [importTurbines, toast, t, windFarmId],
  );

  const canImport = !!windFarmId && !importTurbines.isPending;

  return (
    <div style={tableContainerStyle}>
      <div style={twoColStyle}>
        <div style={sideColStyle}>
          <div style={cardStyle}>
            <CardHeader icon={Wind} title={t('uploads.turbinesImportTitle')} subtitle={t('uploads.turbinesImportHint')} />
            <div style={cardBodyStyle}>
              <StepField n={1} label={t('uploads.farm')} done={!!windFarmId}>
                <select
                  style={selectStyle}
                  value={windFarmId}
                  onChange={(e) => setWindFarmId(e.target.value)}
                  aria-label={t('uploads.selectFarm')}
                >
                  <option value="">{t('uploads.selectFarm')}</option>
                  {(windFarms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </StepField>

              <StepField n={2} label={t('uploads.importTurbines')}>
                <div style={{ ...dropZoneStyle, opacity: canImport ? 1 : 0.6 }}>
                  <span style={dropIconStyle}>
                    {importTurbines.isPending ? (
                      <Loader2 size={22} style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true" />
                    ) : (
                      <UploadCloud size={22} aria-hidden="true" />
                    )}
                  </span>
                  <p style={hintStyle}>
                    {windFarmId ? t('uploads.turbinesImportHint') : t('uploads.pickFarmFirst')}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Upload}
                    onClick={handleImportClick}
                    disabled={!canImport}
                    loading={importTurbines.isPending}
                    title={t('uploads.turbinesImportHint')}
                    style={canImport ? primaryBtnStyle : undefined}
                  >
                    {t('uploads.selectXlsx')}
                  </Button>
                </div>
              </StepField>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                onChange={handleFileSelected}
                style={{ display: 'none' }}
                aria-hidden="true"
              />

              {/* Download template — always enabled */}
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => void downloadTurbineTemplate()}
                title={t('uploads.downloadTemplateHint')}
              >
                {t('uploads.downloadTemplate')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
