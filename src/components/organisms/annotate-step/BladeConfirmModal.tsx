import { modalOverlay, popoverStyle, popoverTitle, popoverQuestion, popoverBtnGroup, cancelBtnStyle, confirmBtnStyle } from '../AnnotateStep.styles';
import type { AnnotateVM } from './useAnnotateStep';

export function BladeConfirmModal({ vm }: { vm: AnnotateVM }) {
  const { t, showBladeConfirm, setShowBladeConfirm, storageKey, setVerticalBlade, pendingVerticalBlade, updateVerticalBladeMutation, selectedBladeLabel } = vm;
  return (
    <>
    {/* ═══ CONFIRMATION MODAL ═══ */}
    {showBladeConfirm && (
      <div style={modalOverlay}>
        <div style={popoverStyle}>
          <div style={popoverTitle}>{t('annotate.updateVerticalBlade')}</div>
          <div style={popoverQuestion}>
            <p style={{ margin: '0 0 12px' }}>{t('annotate.verticalBladeWarning')}</p>
            <b>{t('annotate.confirmVerticalBlade')} &ldquo;{selectedBladeLabel}&rdquo;?</b>
          </div>
          <div style={popoverBtnGroup}>
            <button style={cancelBtnStyle} onClick={() => setShowBladeConfirm(false)}>{t('button.cancel')}</button>
            <button style={confirmBtnStyle} onClick={() => { setVerticalBlade(pendingVerticalBlade); localStorage.setItem(storageKey, pendingVerticalBlade); updateVerticalBladeMutation.mutate(pendingVerticalBlade); setShowBladeConfirm(false); }}>{t('general.confirm')}</button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
