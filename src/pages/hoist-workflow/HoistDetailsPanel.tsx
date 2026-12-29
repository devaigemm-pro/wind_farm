import { useContext, useEffect, useRef, useState } from 'react';
import { Loader2, Camera } from 'lucide-react';
import { useToast } from '@/store/toastStore';
import { useSetHoistReportText, useSetHoistDetails, useHoistLabelPhoto } from '@/hooks/useHoistCertification';
import { readHoistLabel, hoistLabelScore } from '@/utils/hoistLabel';
import { hoistCondition } from '@/services/hoistCertification.service';
import type { HoistDetails } from '@/services/hoistCertification.service';
import {  detailsPanel, detailsHeader, detailsGrid, detailInput, reportTextLabel, reportTextArea, reopenBtn } from '../HoistCertificationWorkflow.styles';
import { CONDITION_KEY, HoistCampaignIdContext, toIsoDate } from './helpers';

/**
 * "Datos del polipasto" printed in the revision detail of the report. The label
 * fields (manufacturer, model, serial, year) are filled ONCE in the background
 * by OCR of the hoist label photo — same approach as the coating method on
 * repairs — and stay editable. The inspection date is the upload date of that
 * photo. The condition is computed from the checks unless set by hand.
 */
export function HoistDetailsPanel({
  details,
  anyFailed,
  readOnly,
  t,
}: {
  details: HoistDetails | null;
  anyFailed: boolean;
  readOnly: boolean;
  t: (k: string) => string;
}) {
  const campaignId = useContext(HoistCampaignIdContext);
  const toast = useToast();
  const save = useSetHoistDetails(campaignId);
  const { data: labelPhoto } = useHoistLabelPhoto(campaignId);
  const [reading, setReading] = useState(false);
  const autoTried = useRef(false);

  const runOcr = async (manual: boolean) => {
    if (!labelPhoto?.url || readOnly) return;
    setReading(true);
    try {
      const found = await readHoistLabel(labelPhoto.urls);
      const cur = details ?? {};
      // Automatic run fills only empty fields; "Leer etiqueta" overwrites with what it found.
      const pick = (k: 'manufacturer' | 'model' | 'serialNumber' | 'year') =>
        found[k] && (manual || !cur[k]) ? { [k]: found[k] } : {};
      await save.mutateAsync({
        ...pick('manufacturer'),
        ...pick('model'),
        ...pick('serialNumber'),
        ...pick('year'),
        ocrAt: new Date().toISOString(),
      });
      if (manual) {
        if (hoistLabelScore(found) > 0) toast.success(t('hoist.labelRead'));
        else toast.error(t('hoist.labelNotRead'));
      }
    } catch (err) {
      if (manual) toast.error((err as Error)?.message || t('hoist.labelNotRead'));
    } finally {
      setReading(false);
    }
  };

  // Background OCR once per certification (ocrAt marks it as done).
  useEffect(() => {
    if (readOnly || autoTried.current || !labelPhoto?.url || details?.ocrAt) return;
    autoTried.current = true;
    void runOcr(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelPhoto?.url, details?.ocrAt, readOnly]);

  // Computed condition (ignores the manual override) for the "Automática" option.
  const autoCondition = hoistCondition(null, anyFailed);
  const field = (k: 'tag' | 'manufacturer' | 'model' | 'serialNumber' | 'year', label: string) => (
    <DetailInput
      key={k}
      label={label}
      value={details?.[k] ?? ''}
      readOnly={readOnly}
      onSave={(v) =>
        save.mutate(
          { [k]: v },
          { onError: (err) => toast.error((err as Error)?.message || t('hoist.reportTextError')) },
        )
      }
    />
  );

  return (
    <div style={detailsPanel}>
      <div style={detailsHeader}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a' }}>{t('hoist.detailsTitle')}</span>
        {!readOnly && (
          <button
            type="button"
            style={{ ...reopenBtn, opacity: labelPhoto?.url && !reading ? 1 : 0.5 }}
            disabled={!labelPhoto?.url || reading}
            onClick={() => void runOcr(true)}
            title={labelPhoto?.url ? t('hoist.readLabelHint') : t('hoist.noLabelPhoto')}
          >
            {reading ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Camera size={14} />}
            {reading ? t('hoist.readingLabel') : t('hoist.readLabel')}
          </button>
        )}
      </div>
      <div style={detailsGrid}>
        {field('tag', t('hoist.tag'))}
        <label style={reportTextLabel}>
          <span>{t('hoist.inspectionDate')}</span>
          <input
            type="date"
            style={detailInput}
            readOnly={readOnly}
            disabled={save.isPending}
            value={details?.inspectionDate || toIsoDate(labelPhoto?.uploadedAt)}
            title={t('hoist.inspectionDateHint')}
            onChange={(e) => {
              if (readOnly) return;
              save.mutate(
                { inspectionDate: e.target.value || null },
                { onError: (err) => toast.error((err as Error)?.message || t('hoist.reportTextError')) },
              );
            }}
          />
        </label>
        {field('manufacturer', t('hoist.manufacturer'))}
        {field('model', t('hoist.model'))}
        {field('serialNumber', t('hoist.serialNumber'))}
        {field('year', t('hoist.manufactureYear'))}
        <label style={reportTextLabel}>
          <span>{t('hoist.condition')}</span>
          <select
            style={detailInput}
            disabled={readOnly || save.isPending}
            value={details?.condition ?? ''}
            onChange={(e) =>
              save.mutate({
                condition: (e.target.value || null) as HoistDetails['condition'],
              })
            }
          >
            <option value="">
              {t('hoist.conditionAuto')}: {t(CONDITION_KEY[autoCondition])}
            </option>
            <option value="certificado">{t('hoist.certified')}</option>
            <option value="certificado_con_observaciones">{t('hoist.certifiedWithObs')}</option>
            <option value="no_certificado">{t('hoist.notCertified')}</option>
          </select>
        </label>
      </div>
    </div>
  );
}

/** Text box that saves on blur, only when the value changed. */
export function DetailInput({
  label,
  value,
  readOnly,
  onSave,
}: {
  label: string;
  value: string;
  readOnly: boolean;
  onSave: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label style={reportTextLabel}>
      <span>{label}</span>
      <input
        style={detailInput}
        value={text}
        readOnly={readOnly}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (!readOnly && text.trim() !== value.trim()) onSave(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

/**
 * Free-text "Comentario" / "Recomendación" of the certification, printed in the
 * report of this turbine. Saves when the field loses focus, only if it changed.
 */
export function ReportTextArea({
  field,
  label,
  value,
  readOnly,
  t,
}: {
  field: 'report_comment' | 'report_recommendation';
  label: string;
  value: string | null;
  readOnly: boolean;
  t: (k: string) => string;
}) {
  const campaignId = useContext(HoistCampaignIdContext);
  const toast = useToast();
  const save = useSetHoistReportText(campaignId);
  const saved = value ?? '';
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  const commit = () => {
    if (readOnly || text.trim() === saved.trim()) return;
    save.mutate(
      { field, value: text },
      {
        onSuccess: () => toast.success(t('hoist.reportTextSaved')),
        onError: (err) => {
          setText(saved);
          toast.error((err as Error)?.message || t('hoist.reportTextError'));
        },
      },
    );
  };
  return (
    <label style={reportTextLabel}>
      <span>{label}</span>
      <textarea
        value={text}
        rows={3}
        readOnly={readOnly}
        disabled={save.isPending}
        placeholder={readOnly ? '' : t('hoist.reportTextPlaceholder')}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        style={reportTextArea}
      />
    </label>
  );
}
