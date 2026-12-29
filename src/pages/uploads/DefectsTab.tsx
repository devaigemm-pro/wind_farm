import { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Upload, UploadCloud, FileSpreadsheet, ExternalLink, Download, Loader2, History } from 'lucide-react';
import { Button, Badge, Skeleton } from '@/components/atoms';
import { EmptyState } from '@/components/molecules';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import { useImportRepairCampaign, useDefectImports, useDefectImportRows } from '@/hooks/useImportRepairCampaign';
import { useWindFarms } from '@/hooks/useWindFarms';
import { useTurbines } from '@/hooks/useTurbines';
import { downloadDefectTemplate } from '@/services/repair-import.service';
import type { RepairImportSummary } from '@/services/repair-import.service';
import { cardBodyStyle, cardStyle, dropIconStyle, dropZoneStyle, hintStyle, mainColStyle, pillStyle, primaryBtnStyle, rowHover, rowStyle, selectStyle, sideColStyle, tableContainerStyle, tableStyle, tdStyle, thStyle, twoColStyle } from './styles';
import { CardHeader, StepField } from './Cards';

export function DefectsTab() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<RepairImportSummary | null>(null);
  const [selectedImportId, setSelectedImportId] = useState<string | null>(null);
  const importRepair = useImportRepairCampaign();

  // Import target: park → turbine (turbine depends on the selected park and
  // resets whenever the park changes). Both required to enable the import.
  const [windFarmId, setWindFarmId] = useState('');
  const [turbineId, setTurbineId] = useState('');
  const { data: windFarms } = useWindFarms();
  const { data: turbines } = useTurbines(windFarmId);

  const { data: imports, isLoading: isLoadingImports } = useDefectImports();
  const { data: importRows, isLoading: isLoadingRows } = useDefectImportRows(selectedImportId);

  const handleImportClick = useCallback(() => {
    if (!windFarmId || !turbineId) {
      toast.warning(t('uploads.pickFarmTurbineFirst'));
      return;
    }
    fileInputRef.current?.click();
  }, [windFarmId, turbineId, toast, t]);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!windFarmId || !turbineId) {
        toast.warning(t('uploads.pickFarmTurbineFirst'));
        return;
      }

      const windFarmName = (windFarms ?? []).find((f) => f.id === windFarmId)?.name;
      const turbineName = (turbines ?? []).find((tb) => tb.id === turbineId)?.name;

      try {
        const result = await importRepair.mutateAsync({
          file,
          windFarmId,
          turbineId,
          windFarmName,
          turbineName,
        });
        setSummary(result);
        if (result.errores.length === 0) {
          toast.success(
            t('uploads.importSuccess')
              .replace('{ok}', String(result.ok))
              .replace('{campaigns}', String(result.campanias.length)),
          );
        } else {
          toast.warning(
            t('uploads.importPartial')
              .replace('{ok}', String(result.ok))
              .replace('{errors}', String(result.errores.length)),
          );
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('uploads.importFailed'));
      }
    },
    [importRepair, toast, t, windFarmId, turbineId, windFarms, turbines],
  );

  const statCardStyle: React.CSSProperties = {
    flex: 1,
    minWidth: '120px',
    padding: 'var(--space-3) var(--space-4)',
    backgroundColor: 'var(--color-neutral-50)',
    border: '1px solid var(--color-neutral-100)',
    borderRadius: 'var(--radius-md)',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  };

  const statValueStyle: React.CSSProperties = {
    fontSize: 'var(--text-xl)',
    fontWeight: 700,
    color: '#111827',
    fontVariantNumeric: 'tabular-nums',
  };

  const statLabelStyle: React.CSSProperties = {
    fontSize: 'var(--text-xs)',
    color: 'var(--color-neutral-500)',
  };

  const canImport = !!windFarmId && !!turbineId && !importRepair.isPending;

  return (
    <div style={tableContainerStyle}>
      <div style={twoColStyle}>
        {/* Left: import action */}
        <div style={sideColStyle}>
          <div style={cardStyle}>
            <CardHeader icon={FileSpreadsheet} title={t('uploads.tabDefects')} subtitle={t('uploads.noImportYet')} />
            <div style={cardBodyStyle}>
              <StepField n={1} label={t('uploads.farm')} done={!!windFarmId}>
                <select
                  style={selectStyle}
                  value={windFarmId}
                  onChange={(e) => {
                    setWindFarmId(e.target.value);
                    setTurbineId('');
                  }}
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

              {/* Turbine select — depends on the selected park */}
              <StepField n={2} label={t('uploads.turbineLabel')} done={!!turbineId}>
                <select
                  style={selectStyle}
                  value={turbineId}
                  onChange={(e) => setTurbineId(e.target.value)}
                  disabled={!windFarmId}
                  aria-label={t('uploads.selectTurbine')}
                >
                  <option value="">{t('uploads.selectTurbine')}</option>
                  {(turbines ?? []).map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.name}
                    </option>
                  ))}
                </select>
              </StepField>

              <StepField n={3} label={t('uploads.importRepair')}>
                <div style={{ ...dropZoneStyle, opacity: canImport ? 1 : 0.6 }}>
                  <span style={dropIconStyle}>
                    {importRepair.isPending ? (
                      <Loader2 size={22} style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true" />
                    ) : (
                      <UploadCloud size={22} aria-hidden="true" />
                    )}
                  </span>
                  <p style={hintStyle}>
                    {windFarmId && turbineId ? t('uploads.importRepairHint') : t('uploads.pickFarmTurbineFirst')}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Upload}
                    onClick={handleImportClick}
                    disabled={importRepair.isPending}
                    loading={importRepair.isPending}
                    title={t('uploads.importRepairHint')}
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
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => void downloadDefectTemplate()}
                title={t('uploads.downloadTemplateHint')}
              >
                {t('uploads.downloadTemplate')}
              </Button>
            </div>
          </div>
        </div>

        {/* Right: result of the last import + history */}
        <div style={mainColStyle}>
          {summary && (
            <div style={cardStyle}>
              <CardHeader icon={FileSpreadsheet} title={t('uploads.importSummaryTitle')} />
              <div style={cardBodyStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                  <div style={statCardStyle}>
                    <span style={statValueStyle}>{summary.total}</span>
                    <span style={statLabelStyle}>{t('uploads.summaryTotal')}</span>
                  </div>
                  <div style={statCardStyle}>
                    <span style={{ ...statValueStyle, color: '#3F6B3F' }}>{summary.ok}</span>
                    <span style={statLabelStyle}>{t('uploads.summaryOk')}</span>
                  </div>
                  <div style={statCardStyle}>
                    <span
                      style={{
                        ...statValueStyle,
                        color: summary.errores.length > 0 ? 'var(--color-danger-500, #ef4444)' : '#111827',
                      }}
                    >
                      {summary.errores.length}
                    </span>
                    <span style={statLabelStyle}>{t('uploads.summaryErrors')}</span>
                  </div>
                </div>

                {/* Affected repair campaigns */}
                {summary.campanias.length > 0 && (
                  <div>
                    <h3
                      style={{
                        margin: '0 0 var(--space-2) 0',
                        fontSize: 'var(--text-xs)',
                        fontWeight: 600,
                        color: 'var(--color-neutral-700)',
                      }}
                    >
                      {t('uploads.affectedCampaigns')} ({summary.campanias.length})
                    </h3>
                    <table style={tableStyle} role="grid" aria-label="Affected repair campaigns">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.turbine')}</th>
                          <th style={thStyle}>{t('uploads.campaign')}</th>
                          <th style={thStyle} />
                        </tr>
                      </thead>
                      <tbody>
                        {summary.campanias.map((c) => (
                          <tr key={c.campaignId}>
                            <td style={tdStyle}>{c.turbina || '—'}</td>
                            <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>{c.nombre || c.campaignId}</td>
                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={ExternalLink}
                                onClick={() => navigate(`/repairs/${c.campaignId}`)}
                              >
                                {t('uploads.viewRepair')}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Row-level errors */}
                {summary.errores.length > 0 && (
                  <div
                    style={{
                      padding: 'var(--space-3) var(--space-4)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-danger-50, #fef2f2)',
                      fontSize: 'var(--text-sm)',
                      color: 'var(--color-neutral-800)',
                    }}
                    role="alert"
                  >
                    <div style={{ fontWeight: 600, marginBottom: 'var(--space-2)' }}>
                      {t('uploads.importErrors')} ({summary.errores.length})
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                      {summary.errores.map((err) => (
                        <li key={err.fila}>
                          {t('uploads.importRow')} {err.fila}: {err.motivo}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Persistent import history (all users) */}
          <div style={cardStyle}>
            {selectedImportId ? (
              <>
                <CardHeader
                  icon={FileSpreadsheet}
                  title={t('uploads.importDetailTitle')}
                  count={importRows?.length}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={ChevronLeft}
                      onClick={() => setSelectedImportId(null)}
                    >
                      {t('uploads.backToHistory')}
                    </Button>
                  }
                />
                {isLoadingRows ? (
                  <div style={{ ...cardBodyStyle, gap: 'var(--space-2)' }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} variant="rect" height="40px" />
                    ))}
                  </div>
                ) : (importRows ?? []).length === 0 ? (
                  <EmptyState
                    icon={FileSpreadsheet}
                    title={t('uploads.importDetailTitle')}
                    description={t('uploads.importRowsEmpty')}
                  />
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={tableStyle} role="grid" aria-label="Import detail rows">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.rowNumber')}</th>
                          <th style={thStyle}>{t('uploads.turbine')}</th>
                          <th style={thStyle}>{t('uploads.farm')}</th>
                          <th style={thStyle}>{t('uploads.rowLocation')}</th>
                          <th style={thStyle}>{t('uploads.rowIdentifier')}</th>
                          <th style={thStyle}>{t('uploads.rowSerial')}</th>
                          <th style={thStyle}>{t('uploads.rowSide')}</th>
                          <th style={thStyle}>{t('uploads.rowType')}</th>
                          <th style={thStyle}>{t('uploads.rowStatus')}</th>
                          <th style={thStyle}>{t('uploads.rowReason')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(importRows ?? []).map((r) => {
                          const isError = r.status === 'error';
                          return (
                            <tr
                              key={r.id}
                              style={{
                                backgroundColor: isError ? 'var(--color-danger-50, #fef2f2)' : undefined,
                              }}
                            >
                              <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums' }}>{r.fila ?? '—'}</td>
                              <td style={tdStyle}>{r.turbina || '—'}</td>
                              <td style={tdStyle}>{r.parque || '—'}</td>
                              <td style={tdStyle}>{r.ubicacionDanio || '—'}</td>
                              <td style={tdStyle}>{r.defectIdentifier || '—'}</td>
                              <td style={tdStyle}>{r.serialPala || '—'}</td>
                              <td style={tdStyle}>{r.lado || '—'}</td>
                              <td style={tdStyle}>{r.tipo || '—'}</td>
                              <td style={tdStyle}>
                                <Badge variant={isError ? 'danger' : 'success'}>
                                  {isError ? t('uploads.statusError') : t('uploads.statusOk')}
                                </Badge>
                              </td>
                              <td
                                style={{
                                  ...tdStyle,
                                  color: isError ? 'var(--color-danger-500, #ef4444)' : 'var(--color-neutral-500)',
                                }}
                              >
                                {r.motivo || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <>
                <CardHeader icon={History} title={t('uploads.importHistory')} count={imports?.length} />
                {isLoadingImports ? (
                  <div style={{ ...cardBodyStyle, gap: 'var(--space-2)' }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} variant="rect" height="40px" />
                    ))}
                  </div>
                ) : (imports ?? []).length === 0 ? (
                  <EmptyState
                    icon={FileSpreadsheet}
                    title={t('uploads.importHistory')}
                    description={t('uploads.importHistoryEmpty')}
                  />
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={tableStyle} role="grid" aria-label="Defect import history">
                      <thead>
                        <tr>
                          <th style={thStyle}>{t('uploads.histFile')}</th>
                          <th style={thStyle}>{t('uploads.histUploadedBy')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histTotal')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histOk')}</th>
                          <th style={{ ...thStyle, textAlign: 'center' }}>{t('uploads.histErrors')}</th>
                          <th style={thStyle}>{t('uploads.histDate')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(imports ?? []).map((imp) => (
                          <tr
                            key={imp.id}
                            style={rowStyle}
                            {...rowHover}
                            onClick={() => setSelectedImportId(imp.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedImportId(imp.id);
                              }
                            }}
                            tabIndex={0}
                            role="row"
                            aria-label={`Import ${imp.fileName ?? imp.id}`}
                          >
                            <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                                <FileSpreadsheet size={14} color="#5A8F5A" />
                                {imp.fileName || '—'}
                              </span>
                            </td>
                            <td style={tdStyle}>{imp.uploadedByName || '—'}</td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span style={pillStyle}>{imp.total}</span>
                            </td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span style={{ ...pillStyle, backgroundColor: 'rgba(90, 143, 90, 0.10)', color: '#3F6B3F' }}>
                                {imp.okCount}
                              </span>
                            </td>
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <span
                                style={
                                  imp.errorCount > 0
                                    ? { ...pillStyle, backgroundColor: 'rgba(239, 68, 68, 0.10)', color: '#B91C1C' }
                                    : pillStyle
                                }
                              >
                                {imp.errorCount}
                              </span>
                            </td>
                            <td style={{ ...tdStyle, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {imp.createdAt ? new Date(imp.createdAt).toLocaleString() : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Tab 3 — Turbines (bulk import of turbines + blades via spreadsheet)
// ═══════════════════════════════════════════════════════════════════════════
