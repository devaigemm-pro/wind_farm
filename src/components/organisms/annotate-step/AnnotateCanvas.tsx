import { C, mainViewerStyle } from '../AnnotateStep.styles';
import type { AnnotateVM } from './useAnnotateStep';

export function AnnotateCanvas({ vm }: { vm: AnnotateVM }) {
  const { role, t, thumbnails, savedAnnotations, selectedThumbnail, setShowEditPopover, showAnnotationPopover, setShowAnnotationPopover, setAnnotationType, setAnnotationCategory, setAnnotationNote, drawingPoints, setDrawingPoints, setIsDrawing, drawStart, setDrawStart, drawEnd, setDrawEnd, drawConfirmed, setDrawConfirmed, drawPhase, setDrawPhase, drawWidth, setDrawWidth, drawShape, setDrawShape, isMouseDownRef, draggingVertexRef, viewerImgRef, viewerContainerRef, viewerLoaded, setViewerLoaded, getImageRect, setEditingAnnotationId, recalcImgContentStyle, zoomLevel, setZoomLevel, panOffset, setPanOffset, isPanning, setIsPanning, panStartRef, imgContrast, setImgContrast, imgBrightness, setImgBrightness, imgSaturation, setImgSaturation, showImageAdjust, setShowImageAdjust, showBladeOverlay, setShowBladeOverlay, imgContentStyle, handleThumbnailSelect, currentThumb } = vm;
  return (
    <>
    {/* Image viewer with click-to-mark annotation (2 points define rectangle) */}
    <div
      ref={viewerContainerRef}
      style={{ ...mainViewerStyle, cursor: drawPhase === 'expanding' ? 'ns-resize' : 'crosshair', position: 'relative' }}
      onWheel={(e) => {
        e.preventDefault();
        if (e.deltaY < 0) {
          setZoomLevel(prev => Math.min(prev + 0.25, 6.0));
        } else {
          setZoomLevel(prev => {
            const next = Math.max(prev - 0.25, 1.0);
            if (next === 1.0) setPanOffset({ x: 0, y: 0 });
            return next;
          });
        }
      }}
      onContextMenu={(e) => { if (zoomLevel > 1) e.preventDefault(); }}
      onMouseDown={(e) => {
        // While the annotation popover is open we still allow dragging pencil
        // polygon vertices (to fine-tune the shape), but block everything else.
        const pencilEditActive = drawShape === 'pencil' && drawConfirmed && drawingPoints.length >= 3;
        if (showAnnotationPopover && !pencilEditActive) return;
        // Middle mouse or right click = pan when zoomed
        if ((e.button === 1 || e.button === 2) && zoomLevel > 1) {
          e.preventDefault();
          setIsPanning(true);
          panStartRef.current = { x: e.clientX, y: e.clientY, ox: panOffset.x, oy: panOffset.y };
          return;
        }
        if (e.button !== 0) return;
        if (role === 'supervisor') return;
        const rect = e.currentTarget.getBoundingClientRect();
        const imgRect = getImageRect(rect);
        const rawX = e.clientX - rect.left;
        const rawY = e.clientY - rect.top;
        const imgX = Math.max(0, Math.min(100, ((rawX - imgRect.offsetX - imgRect.width / 2 - panOffset.x) / zoomLevel + imgRect.width / 2) / imgRect.width * 100));
        const imgY = Math.max(0, Math.min(100, ((rawY - imgRect.offsetY - imgRect.height / 2 - panOffset.y) / zoomLevel + imgRect.height / 2) / imgRect.height * 100));

        if (drawPhase === 'expanding') {
          // Click confirms the width → open popover
          setDrawConfirmed(true);
          setDrawPhase('idle');
          setShowAnnotationPopover(true);
        } else if (drawShape === 'pencil') {
          // Pencil mode: polygon by clicks.
          // Mousedown on an existing vertex → start dragging it.
          // Otherwise → add a new vertex (only while still building, popover closed).
          isMouseDownRef.current = true;
          const TOL = 1.5; // % tolerance to grab a vertex
          const hitIdx = drawingPoints.findIndex(p =>
            Math.sqrt((imgX - p.x) ** 2 + (imgY - p.y) ** 2) <= TOL
          );
          if (hitIdx !== -1) {
            // Begin dragging this existing vertex (works both while building and while editing)
            draggingVertexRef.current = hitIdx;
            setIsDrawing(true);
            setDrawPhase('drawing-line');
          } else if (!showAnnotationPopover) {
            // Add a new vertex to the polygon (only while building)
            setShowEditPopover(false);
            draggingVertexRef.current = -1;
            setDrawingPoints(pts => [...pts, { x: imgX, y: imgY }]);
            setIsDrawing(true);
            setDrawPhase('drawing-line');
            setDrawConfirmed(false);
          }
        } else {
          // Start drawing a new line (Phase 1)
          isMouseDownRef.current = true;
          setDrawStart({ x: imgX, y: imgY });
          setDrawEnd(null);
          setDrawConfirmed(false);
          setDrawWidth(3);
          setDrawPhase('drawing-line');
          setShowEditPopover(false);
        }
      }}
      onMouseMove={(e) => {
        // Pan mode
        if (isPanning && panStartRef.current) {
          const dx = e.clientX - panStartRef.current.x;
          const dy = e.clientY - panStartRef.current.y;
          setPanOffset({ x: panStartRef.current.ox + dx, y: panStartRef.current.oy + dy });
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const imgRect = getImageRect(rect);
        const rawX = e.clientX - rect.left;
        const rawY = e.clientY - rect.top;
        const imgX = Math.max(0, Math.min(100, ((rawX - imgRect.offsetX - imgRect.width / 2 - panOffset.x) / zoomLevel + imgRect.width / 2) / imgRect.width * 100));
        const imgY = Math.max(0, Math.min(100, ((rawY - imgRect.offsetY - imgRect.height / 2 - panOffset.y) / zoomLevel + imgRect.height / 2) / imgRect.height * 100));

        if (drawShape === 'pencil' && isMouseDownRef.current && draggingVertexRef.current !== -1) {
          // Pencil mode: dragging an existing vertex → reposition it
          const vi = draggingVertexRef.current;
          setDrawingPoints(pts => pts.map((p, i) => (i === vi ? { x: imgX, y: imgY } : p)));
        } else if (drawPhase === 'drawing-line' && drawStart && isMouseDownRef.current && drawShape !== 'pencil') {
          // Phase 1: update line endpoint as user drags (only while button held)
          setDrawEnd({ x: imgX, y: imgY });
        } else if (drawPhase === 'expanding' && drawStart && drawEnd) {
          // Phase 2: compute perpendicular distance from mouse to the line
          const dx = drawEnd.x - drawStart.x;
          const dy = drawEnd.y - drawStart.y;
          const lineLen = Math.sqrt(dx * dx + dy * dy);
          if (lineLen > 0) {
            // Perpendicular distance from mouse point to line
            const cx = (drawStart.x + drawEnd.x) / 2;
            const cy = (drawStart.y + drawEnd.y) / 2;
            // Normal vector (perpendicular to line)
            const nx = -dy / lineLen;
            const ny = dx / lineLen;
            // Distance from mouse to center, projected onto normal
            const projDist = Math.abs((imgX - cx) * nx + (imgY - cy) * ny);
            setDrawWidth(Math.max(projDist * 2, 2));
          }
        }
      }}
      onMouseUp={(_e) => {
        isMouseDownRef.current = false;
        if (isPanning) {
          setIsPanning(false);
          panStartRef.current = null;
          return;
        }
        // Pencil mode: mouseup just ends a vertex drag (if any). Polygon is
        // closed/confirmed via double-click (see onDoubleClick handler).
        if (drawShape === 'pencil') {
          draggingVertexRef.current = -1;
          setDrawPhase('idle');
          return;
        }
        // End of line drawing → transition to expanding phase (only for rect/oval)
        if (drawPhase === 'drawing-line' && drawStart && drawEnd) {
          const dx = drawEnd.x - drawStart.x;
          const dy = drawEnd.y - drawStart.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 1) {
            setDrawPhase('expanding');
          } else {
            // Too short, cancel
            setDrawStart(null);
            setDrawEnd(null);
            setDrawPhase('idle');
          }
        }
      }}
      onMouseLeave={() => {
        if (isPanning) {
          setIsPanning(false);
          panStartRef.current = null;
        }
      }}
      onDoubleClick={(e) => {
        if (role === 'supervisor') return;
        if (drawShape !== 'pencil') return;
        if (showAnnotationPopover) return;
        e.preventDefault();
        // A double-click adds two near-identical vertices via the two mousedowns.
        // Deduplicate consecutive vertices that are essentially the same point.
        const DEDUP = 1.5; // % distance under which points are considered duplicates
        const deduped: { x: number; y: number }[] = [];
        for (const p of drawingPoints) {
          const last = deduped[deduped.length - 1];
          if (!last || Math.sqrt((p.x - last.x) ** 2 + (p.y - last.y) ** 2) > DEDUP) {
            deduped.push(p);
          }
        }
        // Need at least 3 vertices to form a closed polygon
        if (deduped.length < 3) {
          return;
        }
        draggingVertexRef.current = -1;
        isMouseDownRef.current = false;
        setDrawingPoints(deduped);
        setIsDrawing(false);
        setDrawPhase('idle');
        // Compute bounding box for storage (x,y = center, w,h = bounding dims)
        const xs = deduped.map(p => p.x);
        const ys = deduped.map(p => p.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        setDrawStart({ x: minX, y: minY });
        setDrawEnd({ x: maxX, y: maxY });
        setDrawConfirmed(true);
        setShowAnnotationPopover(true);
      }}
    >
      {currentThumb ? (
        <>
          {/* Thumbnail as instant placeholder (already cached from sidebar) */}
          <img
            src={currentThumb.src}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
              userSelect: 'none',
              filter: `blur(2px) contrast(${imgContrast}) brightness(${imgBrightness}) saturate(${imgSaturation})`,
              opacity: viewerLoaded ? 0 : 1,
              transition: 'opacity 0.15s ease-out',
              transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px) rotate(${currentThumb.rotation}deg)`,
              transformOrigin: 'center',
            }}
            draggable={false}
          />
          {/* Full resolution image with fade-in */}
          <img
            key={currentThumb.id}
            src={currentThumb.viewerSrc}
            alt="inspection view"
            onLoad={(e) => {
              setViewerLoaded(true);
              const img = e.currentTarget;
              viewerImgRef.current = img;
              recalcImgContentStyle();
            }}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
              userSelect: 'none',
              filter: `contrast(${imgContrast}) brightness(${imgBrightness}) saturate(${imgSaturation})`,
              opacity: viewerLoaded ? 1 : 0,
              transition: 'opacity 0.2s ease-in',
              transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px) rotate(${currentThumb.rotation}deg)`,
              transformOrigin: 'center',
            }}
            draggable={false}
          />
        </>
      ) : (
        <div style={{ width: '100%', height: '100%', background: '#222', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <span style={{ color: '#888', fontSize: 14 }}>Select an image to view</span>
        </div>
      )}

      {/* ─── Image Adjustment Panel (floating, top-right) ─────────────── */}
      {showImageAdjust && (
        <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 20, background: 'var(--color-neutral-0)', borderRadius: 8, padding: '16px 20px', boxShadow: '0 2px 12px rgba(0,0,0,0.15)', minWidth: 220, pointerEvents: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>Image Adjustments</span>
            <button onClick={() => setShowImageAdjust(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#888"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
            </button>
          </div>
          <div style={{ marginBottom: 14 }}>
            <span style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 4 }}>{t('annotate.contrast')}</span>
            <input type="range" min="0" max="2" step="0.1" value={imgContrast} onChange={e => setImgContrast(Number(e.target.value))} style={{ width: '100%', accentColor: C.primary }} />
            <span style={{ fontSize: 11, color: C.muted, float: 'right' }}>{imgContrast.toFixed(1)}</span>
          </div>
          <div style={{ marginBottom: 14 }}>
            <span style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 4 }}>{t('annotate.brightness')}</span>
            <input type="range" min="0" max="2" step="0.1" value={imgBrightness} onChange={e => setImgBrightness(Number(e.target.value))} style={{ width: '100%', accentColor: C.primary }} />
            <span style={{ fontSize: 11, color: C.muted, float: 'right' }}>{imgBrightness.toFixed(1)}</span>
          </div>
          <div style={{ marginBottom: 14 }}>
            <span style={{ fontSize: 12, color: C.muted, display: 'block', marginBottom: 4 }}>{t('annotate.saturation')}</span>
            <input type="range" min="0" max="10" step="0.5" value={imgSaturation} onChange={e => setImgSaturation(Number(e.target.value))} style={{ width: '100%', accentColor: C.primary }} />
            <span style={{ fontSize: 11, color: C.muted, float: 'right' }}>{imgSaturation.toFixed(1)}</span>
          </div>
          <button onClick={() => { setImgContrast(1); setImgBrightness(1); setImgSaturation(1); }} style={{ width: '100%', padding: '6px 12px', fontSize: 12, fontWeight: 600, border: 'none', borderRadius: 4, cursor: 'pointer', background: '#E0E0E0', color: '#333B46' }}>
            Reset
          </button>
        </div>
      )}

      {/* ─── Blade Face Overlay (floating, top-left) ─────────────── */}
      {showBladeOverlay && (
        <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 25, pointerEvents: 'auto' }}>
          <div style={{ background: 'var(--color-neutral-0)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.15)', padding: '12px 16px', width: 280, position: 'relative' }}>
            {/* Header with close button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
              <button onClick={() => setShowBladeOverlay(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}>
                <svg width="14" height="14" viewBox="0 0 352 512" fill="#888"><path d="M242.72 256l100.07-100.07c12.28-12.28 12.28-32.19 0-44.48l-22.24-22.24c-12.28-12.28-32.19-12.28-44.48 0L176 189.28 75.93 89.21c-12.28-12.28-32.19-12.28-44.48 0L9.21 111.45c-12.28 12.28-12.28 32.19 0 44.48L109.28 256 9.21 356.07c-12.28 12.28-12.28 32.19 0 44.48l22.24 22.24c12.28 12.28 32.2 12.28 44.48 0L176 322.72l100.07 100.07c12.28 12.28 32.2 12.28 44.48 0l22.24-22.24c12.28-12.28 12.28-32.19 0-44.48L242.72 256z"/></svg>
              </button>
            </div>
            {/* Blade cross-section (horizontal / lying down) with face labels */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              {/* SS button - top */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const blade = currentThumb?.blade || 'A';
                  const currentFace = currentThumb?.face || '';
                  const currentGroup = thumbnails.filter(t => t.blade === blade && t.face === currentFace);
                  const posInGroup = currentGroup.findIndex(t => t.id === selectedThumbnail);
                  const targetGroup = thumbnails.filter(t => t.face === 'SS' && t.blade === blade);
                  const targetIdx = Math.min(Math.max(posInGroup, 0), targetGroup.length - 1);
                  const target = targetGroup[targetIdx] || targetGroup[0];
                  if (target) handleThumbnailSelect(target.id);
                }}
                style={{ padding: '4px 12px', fontSize: 11, fontWeight: 600, border: 'none', borderRadius: 4, cursor: 'pointer', background: currentThumb?.face === 'SS' ? '#5A8F5A' : '#f5f5f5', color: currentThumb?.face === 'SS' ? '#fff' : '#5A8F5A' }}
              >SS</button>
              {/* Blade shape SVG - horizontal (lying down) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const blade = currentThumb?.blade || 'A';
                    const currentFace = currentThumb?.face || '';
                    const currentGroup = thumbnails.filter(t => t.blade === blade && t.face === currentFace);
                    const posInGroup = currentGroup.findIndex(t => t.id === selectedThumbnail);
                    const targetGroup = thumbnails.filter(t => t.face === 'LE' && t.blade === blade);
                    const targetIdx = Math.min(Math.max(posInGroup, 0), targetGroup.length - 1);
                    const target = targetGroup[targetIdx] || targetGroup[0];
                    if (target) handleThumbnailSelect(target.id);
                  }}
                  style={{ padding: '4px 12px', fontSize: 11, fontWeight: 600, border: 'none', borderRadius: 4, cursor: 'pointer', background: currentThumb?.face === 'LE' ? '#5A8F5A' : '#f5f5f5', color: currentThumb?.face === 'LE' ? '#fff' : '#5A8F5A' }}
                >LE</button>
                <img src="/airfoil.png" alt="blade" style={{ width: 140, height: 56, objectFit: 'contain', pointerEvents: 'none' }} />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const blade = currentThumb?.blade || 'A';
                    const currentFace = currentThumb?.face || '';
                    const currentGroup = thumbnails.filter(t => t.blade === blade && t.face === currentFace);
                    const posInGroup = currentGroup.findIndex(t => t.id === selectedThumbnail);
                    const targetGroup = thumbnails.filter(t => t.face === 'TE' && t.blade === blade);
                    const targetIdx = Math.min(Math.max(posInGroup, 0), targetGroup.length - 1);
                    const target = targetGroup[targetIdx] || targetGroup[0];
                    if (target) handleThumbnailSelect(target.id);
                  }}
                  style={{ padding: '4px 12px', fontSize: 11, fontWeight: 600, border: 'none', borderRadius: 4, cursor: 'pointer', background: currentThumb?.face === 'TE' ? '#5A8F5A' : '#f5f5f5', color: currentThumb?.face === 'TE' ? '#fff' : '#5A8F5A' }}
                >TE</button>
              </div>
              {/* PS button - bottom */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const blade = currentThumb?.blade || 'A';
                  const currentFace = currentThumb?.face || '';
                  const currentGroup = thumbnails.filter(t => t.blade === blade && t.face === currentFace);
                  const posInGroup = currentGroup.findIndex(t => t.id === selectedThumbnail);
                  const targetGroup = thumbnails.filter(t => t.face === 'PS' && t.blade === blade);
                  const targetIdx = Math.min(Math.max(posInGroup, 0), targetGroup.length - 1);
                  const target = targetGroup[targetIdx] || targetGroup[0];
                  if (target) handleThumbnailSelect(target.id);
                }}
                style={{ padding: '4px 12px', fontSize: 11, fontWeight: 600, border: 'none', borderRadius: 4, cursor: 'pointer', background: currentThumb?.face === 'PS' ? '#5A8F5A' : '#f5f5f5', color: currentThumb?.face === 'PS' ? '#fff' : '#5A8F5A' }}
              >PS</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Annotation Layer (syncs with image zoom/pan) ─────────────── */}
      <div style={{
        position: 'absolute',
        top: imgContentStyle.top,
        left: imgContentStyle.left,
        width: imgContentStyle.width,
        height: imgContentStyle.height,
        transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px)`,
        transformOrigin: 'center',
        pointerEvents: 'none',
        zIndex: 5,
      }}>
      {viewerLoaded && (savedAnnotations[selectedThumbnail] || []).map((ann, idx) => {
        // Check if this is a pencil annotation
        if (ann.note.startsWith('[pencil]')) {
          try {
            const pointsJson = ann.note.replace('[pencil]', '').split('|||')[0] || '[]';
            const points: { x: number; y: number }[] = JSON.parse(pointsJson);
            const userNote = ann.note.split('|||')[1] || '';
            // Compute bounding box top for label
            const ys = points.map(p => p.y);
            const xs = points.map(p => p.x);
            const minY = Math.min(...ys);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2;

            return (
              <div key={idx} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                {/* Label */}
                <div style={{ position: 'absolute', left: `${cx}%`, top: `${minY}%`, transform: 'translate(-50%, -100%)', marginTop: -4, display: 'flex', alignItems: 'center', gap: 4, pointerEvents: 'auto', zIndex: 1 }}>
                  <div style={{ background: 'rgba(255,255,255,0.92)', borderRadius: 4, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#333', whiteSpace: 'nowrap' }}>{ann.type}</span>
                    {role !== 'supervisor' && (
                    <button onClick={() => {
                      setAnnotationType(ann.type);
                      setAnnotationCategory(ann.category);
                      setAnnotationNote(userNote);
                      setDrawShape('pencil');
                      setDrawingPoints(points);
                      const bxs = points.map(p => p.x);
                      const bys = points.map(p => p.y);
                      setDrawStart({ x: Math.min(...bxs), y: Math.min(...bys) });
                      setDrawEnd({ x: Math.max(...bxs), y: Math.max(...bys) });
                      setDrawConfirmed(true);
                      setEditingAnnotationId(ann.id);
                      setShowAnnotationPopover(true);
                    }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#555"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                    </button>
                    )}
                  </div>
                </div>
                {/* SVG closed polygon with semi-transparent orange fill */}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
                  <polygon
                    points={points.map(p => `${p.x},${p.y}`).join(' ')}
                    fill="rgba(255,102,0,0.08)"
                    stroke="#FF6600"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            );
          } catch {
            return null; // malformed pencil data
          }
        }

        // Reconstruct start/end points from center + angle + width
        const rad = (ann.angle || 0) * (Math.PI / 180);
        const halfW = ann.w / 2;
        const startX = ann.x - halfW * Math.cos(rad);
        const startY = ann.y - halfW * Math.sin(rad);
        const endX = ann.x + halfW * Math.cos(rad);
        const endY = ann.y + halfW * Math.sin(rad);
        const halfH = ann.h / 2;
        const nx = -Math.sin(rad);
        const ny = Math.cos(rad);
        const p1x = startX + nx * halfH;
        const p1y = startY + ny * halfH;
        const p2x = endX + nx * halfH;
        const p2y = endY + ny * halfH;
        const p3x = endX - nx * halfH;
        const p3y = endY - ny * halfH;
        const p4x = startX - nx * halfH;
        const p4y = startY - ny * halfH;
        const minY = Math.min(p1y, p2y, p3y, p4y);

        return (
        <div key={idx} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {/* Label — positioned above the annotation bounding box */}
          <div style={{ position: 'absolute', left: `${ann.x}%`, top: `${minY}%`, transform: 'translate(-50%, -100%)', marginTop: -4, display: 'flex', alignItems: 'center', gap: 4, pointerEvents: 'auto', zIndex: 1 }}>
            <div style={{ background: 'rgba(255,255,255,0.92)', borderRadius: 4, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#333', whiteSpace: 'nowrap' }}>{ann.type}</span>
              {role !== 'supervisor' && (
              <button onClick={() => {
                setAnnotationType(ann.type);
                setAnnotationCategory(ann.category);
                setAnnotationNote(ann.note.replace('[oval]', '').replace('[pencil]', ''));
                setDrawShape(ann.note.startsWith('[oval]') ? 'oval' : ann.note.startsWith('[pencil]') ? 'pencil' : 'rect');
                setDrawStart({ x: startX, y: startY });
                setDrawEnd({ x: endX, y: endY });
                setDrawWidth(ann.h);
                setDrawConfirmed(true);
                setEditingAnnotationId(ann.id);
                setShowAnnotationPopover(true);
              }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#555"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
              </button>
              )}
            </div>
          </div>
          {/* SVG shape */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
            {ann.note.startsWith('[oval]') ? (
              <ellipse
                cx={`${ann.x}%`} cy={`${ann.y}%`}
                rx={`${halfW}%`} ry={`${halfH}%`}
                fill="rgba(255, 102, 0, 0.08)" stroke="#FF6600" strokeWidth="2.5"
                style={{ transformOrigin: `${ann.x}% ${ann.y}%`, transform: `rotate(${ann.angle}deg)` }}
              />
            ) : (
              <>
                <line x1={`${p1x}%`} y1={`${p1y}%`} x2={`${p2x}%`} y2={`${p2y}%`} stroke="#FF6600" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p2x}%`} y1={`${p2y}%`} x2={`${p3x}%`} y2={`${p3y}%`} stroke="#FF6600" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p3x}%`} y1={`${p3y}%`} x2={`${p4x}%`} y2={`${p4y}%`} stroke="#FF6600" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p4x}%`} y1={`${p4y}%`} x2={`${p1x}%`} y2={`${p1y}%`} stroke="#FF6600" strokeWidth="2.5" strokeLinecap="square" />
              </>
            )}
          </svg>
        </div>
        );
      })}

      {/* Current drawing — line + expanding rectangle (not for pencil mode) */}
      {drawShape !== 'pencil' && drawStart && (() => {
        if (!drawEnd) {
          return null;
        }
        const dx = drawEnd.x - drawStart.x;
        const dy = drawEnd.y - drawStart.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) return null;
        const w = dist;
        const h = drawWidth;
        const isLine = drawPhase === 'drawing-line';

        if (isLine) {
          // Phase 1: SVG line
          return (
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
              <line
                x1={`${drawStart.x}%`} y1={`${drawStart.y}%`}
                x2={`${drawEnd.x}%`} y2={`${drawEnd.y}%`}
                stroke="#FF3300" strokeWidth="2.5" strokeLinecap="round"
              />
            </svg>
          );
        }

        // Phase 2 (expanding) or confirmed: SVG polygon for the rectangle
        // Calculate 4 corners of the rotated rectangle using the line as center axis
        const rad = Math.atan2(dy, dx);
        // Normal vector (perpendicular to line direction)
        const nx = -Math.sin(rad); // perpendicular x
        const ny = Math.cos(rad);  // perpendicular y
        const halfH = h / 2;
        // 4 corners: start ± halfH along normal, end ± halfH along normal
        const p1x = drawStart.x + nx * halfH;
        const p1y = drawStart.y + ny * halfH;
        const p2x = drawEnd.x + nx * halfH;
        const p2y = drawEnd.y + ny * halfH;
        const p3x = drawEnd.x - nx * halfH;
        const p3y = drawEnd.y - ny * halfH;
        const p4x = drawStart.x - nx * halfH;
        const p4y = drawStart.y - ny * halfH;

        return (
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
            {/* Center line (dashed) */}
            <line
              x1={`${drawStart.x}%`} y1={`${drawStart.y}%`}
              x2={`${drawEnd.x}%`} y2={`${drawEnd.y}%`}
              stroke="#FF3300" strokeWidth="1.5" strokeDasharray="6 3" opacity="0.7"
            />
            {drawShape === 'rect' ? (
              /* Rectangle as 4 lines */
              <>
                <line x1={`${p1x}%`} y1={`${p1y}%`} x2={`${p2x}%`} y2={`${p2y}%`} stroke="#FF3300" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p2x}%`} y1={`${p2y}%`} x2={`${p3x}%`} y2={`${p3y}%`} stroke="#FF3300" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p3x}%`} y1={`${p3y}%`} x2={`${p4x}%`} y2={`${p4y}%`} stroke="#FF3300" strokeWidth="2.5" strokeLinecap="square" />
                <line x1={`${p4x}%`} y1={`${p4y}%`} x2={`${p1x}%`} y2={`${p1y}%`} stroke="#FF3300" strokeWidth="2.5" strokeLinecap="square" />
              </>
            ) : (
              /* Oval — use ellipse with % center and radii in % */
              <ellipse
                cx={`${(drawStart.x + drawEnd.x) / 2}%`}
                cy={`${(drawStart.y + drawEnd.y) / 2}%`}
                rx={`${w / 2}%`}
                ry={`${halfH}%`}
                fill="rgba(255, 51, 0, 0.15)"
                stroke="#FF3300"
                strokeWidth="2.5"
                transform={`rotate(${Math.atan2(dy, dx) * (180 / Math.PI)}, ${50}%, ${50}%)`}
                style={{ transformOrigin: `${(drawStart.x + drawEnd.x) / 2}% ${(drawStart.y + drawEnd.y) / 2}%`, transform: `rotate(${Math.atan2(dy, dx) * (180 / Math.PI)}deg)` }}
              />
            )}
          </svg>
        );
      })()}

      {/* Pencil live building preview — polygon under construction (click to add vertices) */}
      {drawShape === 'pencil' && !drawConfirmed && drawingPoints.length >= 1 && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
          {/* Filled area preview once there are 3+ vertices */}
          {drawingPoints.length >= 3 && (
            <polygon
              points={drawingPoints.map(p => `${p.x},${p.y}`).join(' ')}
              fill="rgba(255,102,0,0.08)"
              stroke="none"
            />
          )}
          {/* Open polyline connecting placed vertices in order */}
          {drawingPoints.length >= 2 && (
            <polyline
              points={drawingPoints.map(p => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#FF6600"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {/* Dashed segment hinting the closing edge (last → first) */}
          {drawingPoints.length >= 3 && (
            <line
              x1={drawingPoints[drawingPoints.length - 1]!.x} y1={drawingPoints[drawingPoints.length - 1]!.y}
              x2={drawingPoints[0]!.x} y2={drawingPoints[0]!.y}
              stroke="#FF6600" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.6"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}
      {/* Vertex handles rendered in a separate SVG (percent coords keep them round) */}
      {drawShape === 'pencil' && !drawConfirmed && drawingPoints.length >= 1 && (
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
          {drawingPoints.map((p, i) => (
            <circle key={i} cx={`${p.x}%`} cy={`${p.y}%`} r="4" fill="#fff" stroke="#FF6600" strokeWidth="2" />
          ))}
        </svg>
      )}

      {/* Pencil confirmed preview (polygon closed, popover open — also used when editing) */}
      {drawShape === 'pencil' && drawConfirmed && drawingPoints.length >= 3 && (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
            <polygon
              points={drawingPoints.map(p => `${p.x},${p.y}`).join(' ')}
              fill="rgba(255,102,0,0.08)"
              stroke="#FF6600"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {/* Draggable vertex handles (percent coords keep them round) */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
            {drawingPoints.map((p, i) => (
              <circle key={i} cx={`${p.x}%`} cy={`${p.y}%`} r="4" fill="#fff" stroke="#FF6600" strokeWidth="2" />
            ))}
          </svg>
        </>
      )}

      </div>{/* end annotation layer */}
    </div>
    </>
  );
}
