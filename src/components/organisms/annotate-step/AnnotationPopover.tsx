import { C, selectStyle, cancelBtnStyle, confirmBtnStyle, editGroupBtn, editGroupBtnActive, annotationPopoverStyle } from '../AnnotateStep.styles';
import type { AnnotateVM } from './useAnnotateStep';

export function AnnotationPopover({ vm }: { vm: AnnotateVM }) {
  const { inspectionId, t, createAnnotation, updateAnnotation, deleteAnnotation, annotationTypes, saveError, setSaveError, computeRootDistance, selectedThumbnail, showAnnotationPopover, setShowAnnotationPopover, annotationType, setAnnotationType, annotationCategory, setAnnotationCategory, annotationNote, setAnnotationNote, annotationSuggestionsOpen, setAnnotationSuggestionsOpen, drawingPoints, setDrawingPoints, setIsDrawing, drawStart, setDrawStart, drawEnd, setDrawEnd, setDrawConfirmed, setDrawPhase, drawWidth, setDrawWidth, drawShape, editingAnnotationId, setEditingAnnotationId, metaSide, metaRootDist } = vm;
  return (
    <>
    {/* Create/Edit annotation popover */}
    {showAnnotationPopover && (
      <div style={annotationPopoverStyle}>
        <h5 style={{ fontSize: 18, fontWeight: 600, color: C.text, margin: '0 0 16px' }}>
          {editingAnnotationId !== null ? t('annotate.editAnnotation') : t('annotate.createAnnotation')}
        </h5>

        {/* Type selector */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, color: C.muted, marginBottom: 4, display: 'block' }}>{t('annotate.type')}</label>
          <select style={{ ...selectStyle, background: 'var(--color-neutral-0)' }} value={annotationType} onChange={e => setAnnotationType(e.target.value)}>
            {annotationTypes.map(at => (
              <option key={at.id} value={at.name}>{at.name}</option>
            ))}
            {annotationTypes.length === 0 && (
              <option value="LE EROSION">LE EROSION</option>
            )}
          </select>
        </div>

        {/* AI Suggestions accordion */}
        <div style={{ border: `1px solid ${C.borderLight}`, borderRadius: 4, marginBottom: 12 }}>
          <button onClick={() => setAnnotationSuggestionsOpen(!annotationSuggestionsOpen)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'none', border: 'none', cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={C.primary}><path d="M7.5 5.6 10 7 8.6 4.5 10 2 7.5 3.4 5 2l1.4 2.5L5 7zm12 9.8L17 14l1.4 2.5L17 19l2.5-1.4L22 19l-1.4-2.5L22 14zM22 2l-2.5 1.4L17 2l1.4 2.5L17 7l2.5-1.4L22 7l-1.4-2.5zm-7.63 5.29a.996.996 0 0 0-1.41 0L1.29 18.96c-.39.39-.39 1.02 0 1.41l2.34 2.34c.39.39 1.02.39 1.41 0L16.7 11.05c.39-.39.39-1.02 0-1.41z"/></svg>
              <span style={{ fontSize: 13, color: C.text }}>Automatic category suggestions</span>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={C.muted} style={{ transform: annotationSuggestionsOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
          </button>
          {annotationSuggestionsOpen && (
            <div style={{ padding: '8px 12px', fontSize: 12, color: C.text, lineHeight: 1.5, borderTop: `1px solid ${C.borderLight}` }}>
              <p style={{ margin: '0 0 8px' }}>A <b>{annotationType}</b> annotation placed on the <b>{metaSide}</b> at <b>{43 - metaRootDist} m from the tip</b> is usually categorized <b>2</b>.</p>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <tbody>
                  <tr style={{ borderBottom: `1px solid ${C.borderLight}` }}>
                    <td style={{ padding: '4px 0' }}>Shell: cracks in longitudinal direction</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>2</td>
                  </tr>
                </tbody>
              </table>
              <p style={{ margin: '8px 0 0', fontSize: 11, color: C.muted, fontStyle: 'italic' }}>CORE Insight cannot be liable for this category suggestion, set it according to your experience.</p>
            </div>
          )}
        </div>

        {/* Category */}
        <div style={{ marginBottom: 12 }}>
          <p style={{ fontSize: 13, color: C.text, margin: '0 0 6px' }}>{t('annotate.category')}</p>
          <div style={{ display: 'flex' }}>
            {[1, 2, 3, 4, 5].map((c, idx) => (
              <button key={c} onClick={() => setAnnotationCategory(c)} style={{
                ...editGroupBtn,
                ...(annotationCategory === c ? editGroupBtnActive : {}),
                borderRadius: idx === 0 ? '4px 0 0 4px' : idx === 4 ? '0 4px 4px 0' : 0,
                marginLeft: idx === 0 ? 0 : -1,
              }}>{c}</button>
            ))}
          </div>
        </div>

        {/* Note */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 12, color: C.muted, marginBottom: 4, display: 'block' }}>{t('annotate.note')}</label>
          <textarea
            value={annotationNote}
            onChange={e => setAnnotationNote(e.target.value)}
            placeholder={t('annotate.notePlaceholder')}
            style={{ ...selectStyle, background: 'var(--color-neutral-0)', minHeight: 40, resize: 'vertical', fontFamily: 'inherit' }}
          />
        </div>

        {/* Error message */}
        {saveError && (
          <div style={{ padding: '8px 10px', marginBottom: 8, background: '#FEE2E2', color: '#DC2626', borderRadius: 4, fontSize: 12 }}>
            Error: {saveError}
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button style={cancelBtnStyle} onClick={() => { setShowAnnotationPopover(false); setDrawStart(null); setDrawEnd(null); setDrawConfirmed(false); setDrawPhase('idle'); setDrawWidth(3); setDrawingPoints([]); setIsDrawing(false); setEditingAnnotationId(null); setSaveError(null); }}>{t('button.cancel')}</button>
          {editingAnnotationId !== null && (
            <button style={{ ...confirmBtnStyle, background: '#F15959' }} onClick={() => {
              
              // Delete annotation from DB
              deleteAnnotation.mutate(editingAnnotationId);
              setDrawStart(null);
              setDrawEnd(null);
              setDrawConfirmed(false);
              setDrawPhase('idle');
              setDrawWidth(3);
              setEditingAnnotationId(null);
              setShowAnnotationPopover(false);
              setAnnotationNote('');
            }}>{t('button.delete')}</button>
          )}
          <button style={{ ...confirmBtnStyle, background: C.primary }} onClick={() => {
            
            if (editingAnnotationId !== null) {
              // Update existing annotation in DB
              if (drawShape === 'pencil' && drawingPoints.length >= 2) {
                const xs = drawingPoints.map(p => p.x);
                const ys = drawingPoints.map(p => p.y);
                const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
                const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
                const w = Math.max(...xs) - Math.min(...xs);
                const h = Math.max(...ys) - Math.min(...ys);
                const notePayload = '[pencil]' + JSON.stringify(drawingPoints) + '|||' + annotationNote;
                updateAnnotation.mutate({ id: editingAnnotationId, x: cx, y: cy, w: w || 1, h: h || 1, angle: 0, type: annotationType, category: annotationCategory, note: notePayload });
              } else if (drawStart && drawEnd) {
                const dx = drawEnd.x - drawStart.x;
                const dy = drawEnd.y - drawStart.y;
                const angle = Math.atan2(dy, dx) * (180 / Math.PI);
                const cx = (drawStart.x + drawEnd.x) / 2;
                const cy = (drawStart.y + drawEnd.y) / 2;
                const w = Math.sqrt(dx * dx + dy * dy);
                const h = drawWidth;
                // Store x,y as center point, w/h as rotated dimensions
                updateAnnotation.mutate({ id: editingAnnotationId, x: cx, y: cy, w, h, angle, type: annotationType, category: annotationCategory, note: (drawShape === 'oval' ? '[oval]' : '') + annotationNote });
              }
            } else {
              // Create new annotation in DB
              if (drawShape === 'pencil' && drawingPoints.length >= 2) {
                const xs = drawingPoints.map(p => p.x);
                const ys = drawingPoints.map(p => p.y);
                const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
                const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
                const w = Math.max(...xs) - Math.min(...xs);
                const h = Math.max(...ys) - Math.min(...ys);
                const notePayload = '[pencil]' + JSON.stringify(drawingPoints) + '|||' + annotationNote;
                createAnnotation.mutate({
                  inspectionId,
                  thumbnailId: selectedThumbnail,
                  x: cx, y: cy, w: w || 1, h: h || 1,
                  angle: 0,
                  type: annotationType,
                  category: annotationCategory,
                  note: notePayload,
                  rootDistance: computeRootDistance(selectedThumbnail, cy),
                }, {
                  onError: (err) => {
                    setSaveError(err instanceof Error ? err.message : t('annotate.saveFailed'));
                  },
                });
              } else if (drawStart && drawEnd) {
                const dx = drawEnd.x - drawStart.x;
                const dy = drawEnd.y - drawStart.y;
                const angle = Math.atan2(dy, dx) * (180 / Math.PI);
                const cx = (drawStart.x + drawEnd.x) / 2;
                const cy = (drawStart.y + drawEnd.y) / 2;
                const w = Math.sqrt(dx * dx + dy * dy);
                const h = drawWidth;
                createAnnotation.mutate({
                  inspectionId,
                  thumbnailId: selectedThumbnail,
                  x: cx, y: cy, w, h,
                  angle,
                  type: annotationType,
                  category: annotationCategory,
                  note: (drawShape === 'oval' ? '[oval]' : '') + annotationNote,
                  rootDistance: computeRootDistance(selectedThumbnail, cy),
                }, {
                  onError: (err) => {
                    setSaveError(err instanceof Error ? err.message : t('annotate.saveFailed'));
                  },
                });
              }
            }
            setDrawStart(null);
            setDrawEnd(null);
            setDrawConfirmed(false);
            setDrawPhase('idle');
            setDrawWidth(3);
            setDrawingPoints([]);
            setIsDrawing(false);
            setEditingAnnotationId(null);
            setShowAnnotationPopover(false);
            setAnnotationNote('');
            setSaveError(null);
          }}>{t('button.save')}</button>
        </div>
      </div>
    )}
    </>
  );
}
