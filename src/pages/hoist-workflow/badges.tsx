import { useContext, useEffect, useState } from 'react';
import { Ruler, CircleCheck, CircleX, CircleDashed } from 'lucide-react';
import { useToast } from '@/store/toastStore';
import { useSetHoistItemValue, useSetHoistItemPassed } from '@/hooks/useHoistCertification';
import { C,  valueInput, stateBadge } from '../HoistCertificationWorkflow.styles';
import { HoistCampaignIdContext } from './helpers';

/**
 * Text box for web-editable items: shows the value sent by the app and lets the
 * user correct it before generating the report. Saves on blur or Enter, only
 * when the text changed; an empty box clears the value.
 */
export function EditableValue({
  itemCode,
  value,
  t,
}: {
  itemCode: string;
  value: number | string | null;
  t: (k: string) => string;
}) {
  const campaignId = useContext(HoistCampaignIdContext);
  const toast = useToast();
  const setValue = useSetHoistItemValue(campaignId);
  const saved = value === null || value === undefined ? '' : String(value);
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  const commit = () => {
    if (text.trim() === saved.trim()) return;
    setValue.mutate(
      { itemCode, value: text },
      {
        onSuccess: () => toast.success(t('hoist.valueSaved')),
        onError: (err) => {
          setText(saved);
          toast.error((err as Error)?.message || t('hoist.valueError'));
        },
      },
    );
  };
  return (
    <input
      type="text"
      aria-label={t('hoist.editValue')}
      title={t('hoist.editValue')}
      placeholder={t('hoist.noData')}
      value={text}
      disabled={setValue.isPending}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setText(saved);
      }}
      style={valueInput}
    />
  );
}

/** Cumple / No cumple / Sin dato selector of a check item (web override). */
export function EditableCheck({
  itemCode,
  passed,
  t,
}: {
  itemCode: string;
  passed: boolean | null;
  t: (k: string) => string;
}) {
  const campaignId = useContext(HoistCampaignIdContext);
  const toast = useToast();
  const setPassed = useSetHoistItemPassed(campaignId);
  const value = passed === true ? 'pass' : passed === false ? 'fail' : '';
  const color =
    passed === true
      ? { background: C.passBg, color: C.pass }
      : passed === false
        ? { background: C.failBg, color: C.fail }
        : { background: C.naBg, color: C.na };
  return (
    <select
      aria-label={t('hoist.editCheck')}
      title={t('hoist.editCheck')}
      value={value}
      disabled={setPassed.isPending}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const v = e.target.value;
        setPassed.mutate(
          { itemCode, passed: v === 'pass' ? true : v === 'fail' ? false : null },
          {
            onSuccess: () => toast.success(t('hoist.valueSaved')),
            onError: (err) => toast.error((err as Error)?.message || t('hoist.valueError')),
          },
        );
      }}
      style={{ ...stateBadge, ...color, border: 'none', cursor: 'pointer', fontWeight: 600 }}
    >
      <option value="">{t('hoist.noData')}</option>
      <option value="pass">{t('hoist.pass')}</option>
      <option value="fail">{t('hoist.fail')}</option>
    </select>
  );
}

export function CheckBadge({ passed, t }: { passed: boolean | null; t: (k: string) => string }) {
  if (passed === true) {
    return (
      <span style={{ ...stateBadge, background: C.passBg, color: C.pass }}>
        <CircleCheck size={13} /> {t('hoist.pass')}
      </span>
    );
  }
  if (passed === false) {
    return (
      <span style={{ ...stateBadge, background: C.failBg, color: C.fail }}>
        <CircleX size={13} /> {t('hoist.fail')}
      </span>
    );
  }
  return (
    <span style={{ ...stateBadge, background: C.naBg, color: C.na }}>
      <CircleDashed size={13} /> {t('hoist.noData')}
    </span>
  );
}

export function MeasurementBadge({
  value,
  unit,
  t,
}: {
  value: number | string | null;
  unit: string | null;
  t: (k: string) => string;
}) {
  if (value === null || value === '') {
    return (
      <span style={{ ...stateBadge, background: C.naBg, color: C.na }}>
        <CircleDashed size={13} /> {t('hoist.noData')}
      </span>
    );
  }
  return (
    <span style={{ ...stateBadge, background: '#EFF5EF', color: C.brand }}>
      <Ruler size={13} /> {value}
      {unit ? ` ${unit}` : ''}
    </span>
  );
}

// ─── Photo card ───────────────────────────────────────────────────────────────
