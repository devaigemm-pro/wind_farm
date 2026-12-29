import { supabase } from '@/lib/supabase';
import { C, imageBarStyle, navBtnStyle, flagBtnStyle, metaTextStyle, metaSep, editBtnStyle, actionBtnStyle, cancelBtnStyle, confirmBtnStyle, editPopoverStyle, editFieldLabel, editGroupBtn, editGroupBtnActive, editNumberInput } from '../AnnotateStep.styles';
import type { TablesUpdate } from '@/types/supabase';
import { FACE_SHORT_TO_DB } from './useAnnotateStep';
import type { AnnotateVM } from './useAnnotateStep';

export function AnnotateImageToolbar({ vm }: { vm: AnnotateVM }) {
  const { role, t, queryClient, photos, letterToBladeId, bladeSerials, rotatePhoto, taggedPhotos, selectedThumbnail, setSelectedThumbnail, showEditPopover, setShowEditPopover, drawShape, setDrawShape, editBlade, setEditBlade, editSide, setEditSide, editRootDistance, setEditRootDistance, editDistanceToBlade, setEditDistanceToBlade, metaBlade, setMetaBlade, metaSide, setMetaSide, metaRootDist, setMetaRootDist, metaDistBlade, setMetaDistBlade, zoomLevel, handleZoomIn, handleZoomOut, handleZoomReset, showImageAdjust, setShowImageAdjust, showBladeOverlay, setShowBladeOverlay, flatFilteredThumbs, currentThumbIndex, handlePrevPhoto, handleNextPhoto, handleToggleFlag, currentThumb } = vm;
  return (
    <>
    {/* Image toolbar bar */}
    <div style={imageBarStyle}>
      {/* Left: nav buttons + flag */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{ display: 'flex' }}>
          <button style={{ ...navBtnStyle, borderRadius: '4px 0 0 4px' }} title={t('annotate.previous')} onClick={handlePrevPhoto}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={C.primary}><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>
          </button>
          <button style={{ ...navBtnStyle, borderRadius: '0 4px 4px 0', borderLeft: 'none' }} title={t('annotate.next')} onClick={handleNextPhoto}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={C.primary}><path d="m6 18 8.5-6L6 6zM16 6v12h2V6z"/></svg>
          </button>
        </div>
        {role !== 'supervisor' && (
        <button style={{ ...flagBtnStyle, background: taggedPhotos.has(selectedThumbnail) ? 'rgba(255, 235, 59, 0.2)' : 'transparent' }} title={t('annotate.flag')} onClick={handleToggleFlag}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFEB3B"><path d="M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>
        </button>
        )}
        {/* Shape toggle: rect / oval */}
        {role !== 'supervisor' && (
        <div style={{ display: 'flex', border: `1px solid ${C.primary}`, borderRadius: 4, overflow: 'hidden', marginLeft: 4 }}>
          <button onClick={() => setDrawShape('rect')} style={{ padding: '4px 8px', background: drawShape === 'rect' ? C.primary : 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title={t('annotate.rectangle')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={drawShape === 'rect' ? '#fff' : C.primary}><path d="M3 5v14h18V5H3zm16 12H5V7h14v10z"/></svg>
          </button>
          <button onClick={() => setDrawShape('oval')} style={{ padding: '4px 8px', background: drawShape === 'oval' ? C.primary : 'transparent', border: 'none', borderLeft: `1px solid ${C.primary}`, cursor: 'pointer', display: 'flex', alignItems: 'center' }} title={t('annotate.oval')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={drawShape === 'oval' ? '#fff' : C.primary}><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z"/></svg>
          </button>
          <button onClick={() => setDrawShape('pencil')} style={{ padding: '4px 8px', background: drawShape === 'pencil' ? C.primary : 'transparent', border: 'none', borderLeft: `1px solid ${C.primary}`, cursor: 'pointer', display: 'flex', alignItems: 'center' }} title={t('annotate.pencil')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={drawShape === 'pencil' ? '#fff' : C.primary}><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
          </button>
        </div>
        )}
      </div>

      {/* Center: metadata info */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'center' }}>
        <span style={metaTextStyle}>
          <span>{t('annotate.blade')}</span><strong>{metaBlade}-{bladeSerials[metaBlade]}</strong>
          <span style={metaSep}>|</span>
          <span>{t('annotate.side')}</span><strong>{metaSide}</strong>
          <span style={metaSep}>|</span>
          <span>{t('annotate.bladeRootDistance')}</span><strong>{metaRootDist} m</strong>
          <span style={metaSep}>|</span>
          <span>{t('annotate.distanceToBlade')}</span><strong>{metaDistBlade} m</strong>
        </span>
        <div style={{ position: 'relative' }}>
          {role !== 'supervisor' && <button style={editBtnStyle} onClick={() => setShowEditPopover(!showEditPopover)}>Edit</button>}
          {/* Edit popover anchored to Edit button */}
          {showEditPopover && (
            <div style={editPopoverStyle}>
              {/* Blade */}
              <span style={editFieldLabel}>Blade</span>
              <div style={{ display: 'flex', marginBottom: 16 }}>
                {['A', 'B', 'C'].map((b, idx) => (
                  <button key={b} onClick={() => setEditBlade(b)} style={{
                    ...editGroupBtn,
                    ...(editBlade === b ? editGroupBtnActive : {}),
                    borderRadius: idx === 0 ? '4px 0 0 4px' : idx === 2 ? '0 4px 4px 0' : 0,
                    marginLeft: idx === 0 ? 0 : -1,
                  }}>{b}</button>
                ))}
              </div>

              {/* Side */}
              <span style={editFieldLabel}>Side</span>
              <div style={{ display: 'flex', marginBottom: 16 }}>
                {['PS', 'SS', 'LE', 'TE'].map((s, idx) => (
                  <button key={s} onClick={() => setEditSide(s)} style={{
                    ...editGroupBtn,
                    ...(editSide === s ? editGroupBtnActive : {}),
                    borderRadius: idx === 0 ? '4px 0 0 4px' : idx === 3 ? '0 4px 4px 0' : 0,
                    marginLeft: idx === 0 ? 0 : -1,
                  }}>{s}</button>
                ))}
              </div>

              {/* Blade root distance */}
              <span style={editFieldLabel}>Blade root distance (m)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={editRootDistance}
                  onChange={e => setEditRootDistance(Number(e.target.value))}
                  style={{ flex: 1, accentColor: C.primary }}
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={editRootDistance}
                  onChange={e => setEditRootDistance(Number(e.target.value))}
                  style={editNumberInput}
                />
              </div>

              {/* Distance to blade */}
              <span style={editFieldLabel}>Distance to blade (m)</span>
              <div style={{ marginBottom: 16 }}>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={editDistanceToBlade}
                  onChange={e => setEditDistanceToBlade(Number(e.target.value))}
                  style={editNumberInput}
                />
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: 12 }}>
                <button style={cancelBtnStyle} onClick={() => setShowEditPopover(false)}>{t('button.cancel')}</button>
                <button style={{ ...confirmBtnStyle, background: C.primary }} onClick={async () => {
                  setMetaBlade(editBlade);
                  setMetaSide(editSide);
                  setMetaRootDist(editRootDistance);
                  setMetaDistBlade(editDistanceToBlade);
                  setShowEditPopover(false);
                  // Persist changes to inspection_photo in DB
                  if (selectedThumbnail) {
                    const photo = photos.find(p => p.id === selectedThumbnail);
                    if (photo) {
                      try {
                        // First read current metadata to preserve existing fields
                        const db = supabase;
                        const { data: currentRow } = await db
                          .from('inspection_photo')
                          .select('metadata')
                          .eq('id', selectedThumbnail)
                          .single();
                        const currentMeta = (currentRow?.metadata as Record<string, unknown>) || {};
                        const updates: TablesUpdate<'inspection_photo'> = {
                          metadata: {
                            ...currentMeta,
                            blade_root_distance: editRootDistance,
                            distance_to_blade: editDistanceToBlade,
                          },
                        };
                        // Update blade_id if blade changed
                        const newBladeId = letterToBladeId[editBlade];
                        if (newBladeId && newBladeId !== photo.bladeId) {
                          updates.blade_id = newBladeId;
                        }
                        // Update face if side changed
                        const newFace = FACE_SHORT_TO_DB[editSide];
                        if (newFace && newFace !== photo.face) {
                          updates.face = newFace;
                        }
                        const { error: updateError } = await db
                          .from('inspection_photo')
                          .update(updates)
                          .eq('id', selectedThumbnail);
                        if (updateError) throw updateError;
                        // The photo list and the photo→blade map (used by RESULTS) are cached for
                        // up to 30 min: refresh them so a blade/face change shows up right away.
                        await queryClient.invalidateQueries({ queryKey: ['inspection-photos'] });
                        await queryClient.invalidateQueries({ queryKey: ['photo-blade-map'] });
                      } catch (err) {
                        console.error('[AnnotateStep] Failed to persist photo edit:', err);
                      }
                    }
                  }
                }}>{t('button.save')}</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: zoom + adjustments + download + delete */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {/* Zoom controls */}
        <div style={{ display: 'flex', alignItems: 'center', border: `1px solid ${C.primary}`, borderRadius: 4, overflow: 'hidden', marginRight: 4 }}>
          <button onClick={handleZoomOut} style={{ padding: '4px 8px', background: 'transparent', border: 'none', borderRight: `1px solid ${C.primary}`, cursor: 'pointer', fontSize: 14, fontWeight: 600, color: C.primary, lineHeight: 1 }} title={t('annotate.zoomOut')}>−</button>
          <button onClick={handleZoomReset} style={{ padding: '4px 8px', background: 'transparent', border: 'none', borderRight: `1px solid ${C.primary}`, cursor: 'pointer', fontSize: 11, color: C.primary, lineHeight: 1, minWidth: 40, textAlign: 'center' }} title={t('annotate.resetZoom')}>x{zoomLevel.toFixed(1)}</button>
          <button onClick={handleZoomIn} style={{ padding: '4px 8px', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: C.primary, lineHeight: 1 }} title={t('annotate.zoomIn')}>+</button>
        </div>
        <button style={{ ...actionBtnStyle, borderColor: showBladeOverlay ? C.primary : undefined, background: showBladeOverlay ? C.primaryLight : 'transparent' }} title={t('annotate.bladeFaceView')} onClick={() => setShowBladeOverlay(v => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill={showBladeOverlay ? C.primary : '#555'}><path d="M7.47 21.49C4.2 19.93 1.86 16.76 1.5 13H0c.51 6.16 5.66 11 11.95 11 .23 0 .44-.02.66-.03L8.8 20.15l-1.33 1.34zM12.05 0c-.23 0-.44.02-.66.04l3.81 3.81 1.33-1.33C19.8 4.07 22.14 7.24 22.5 11H24c-.51-6.16-5.66-11-11.95-11zM16 14h2V8c0-1.11-.9-2-2-2h-6v2h6v6zm-8 2V4H6v2H4v2h2v8c0 1.1.9 2 2 2h8v2h2v-2h2v-2H8z"/></svg>
        </button>
        <button style={{ ...actionBtnStyle, borderColor: showImageAdjust ? C.primary : undefined, background: showImageAdjust ? C.primaryLight : 'transparent' }} title={t('annotate.imageAdjustments')} onClick={() => setShowImageAdjust(v => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill={showImageAdjust ? C.primary : '#555'}><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18V4c4.41 0 8 3.59 8 8s-3.59 8-8 8z"/></svg>
        </button>
        {role !== 'supervisor' && (
        <button style={actionBtnStyle} title={t('annotate.rotatePhoto') || 'Rotate 90°'} onClick={() => {
          if (!selectedThumbnail) return;
          rotatePhoto.mutate({ photoId: selectedThumbnail, currentRotation: currentThumb?.rotation || 0 });
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#5A8F5A"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>
        </button>
        )}
        <button style={actionBtnStyle} title={t('annotate.downloadPhoto')} onClick={() => {
          if (!currentThumb) return;
          const url = currentThumb.viewerSrc;
          const filename = currentThumb.id + '.jpg';
          // Fetch and download as blob to bypass CORS/signed URL issues
          fetch(url)
            .then(res => res.blob())
            .then(blob => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = filename;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(a.href);
            })
            .catch(() => {
              // Fallback: open in new tab
              window.open(url, '_blank');
            });
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill={C.primary}><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96M17 13l-5 5-5-5h3V9h4v4z"/></svg>
        </button>
        {role !== 'supervisor' && (
        <button style={{ ...actionBtnStyle, borderColor: '#F15959', color: '#F15959' }} title={t('annotate.deletePhoto')} onClick={async () => {
          if (!selectedThumbnail) return;
          try {
            const db = supabase;
            // Get storage path before deleting row
            const photo = photos.find(p => p.id === selectedThumbnail);
            // Delete annotations associated with this photo
            await db.from('annotation').delete().eq('thumbnail_id', selectedThumbnail);
            // Delete the inspection_photo row
            await db.from('inspection_photo').delete().eq('id', selectedThumbnail);
            // Delete files from storage if we have the path
            if (photo && photo.storagePath && photo.storagePath.startsWith('inspection-imports/')) {
              const originalPath = photo.storagePath.includes('?') ? photo.storagePath.split('?')[0] : photo.storagePath;
              // Only delete if it's a real storage path (not a signed URL)
              if (originalPath && !originalPath.startsWith('http')) {
                const lastSlash = originalPath.lastIndexOf('/');
                const dir = originalPath.substring(0, lastSlash);
                const filename = originalPath.substring(lastSlash + 1);
                await supabase.storage.from('asset-documents').remove([originalPath, `${dir}/thumb_${filename}`]);
              }
            }
            // Navigate to next photo and refetch
            const nextIndex = currentThumbIndex < flatFilteredThumbs.length - 1 ? currentThumbIndex + 1 : Math.max(0, currentThumbIndex - 1);
            const nextThumb = flatFilteredThumbs[nextIndex];
            if (nextThumb && nextThumb.id !== selectedThumbnail) {
              setSelectedThumbnail(nextThumb.id);
            }
            // Invalidate queries to refresh photo list without page reload
            await queryClient.invalidateQueries({ queryKey: ['inspection-photos'] });
            await queryClient.invalidateQueries({ queryKey: ['annotations-multi'] });
          } catch (err) {
            console.error('[AnnotateStep] Failed to delete photo:', err);
          }
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#F15959"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z"/></svg>
        </button>
        )}
      </div>
    </div>
    </>
  );
}
