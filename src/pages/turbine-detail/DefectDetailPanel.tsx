import { useState, useRef } from 'react';
import { Plus } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import { type TurbineDefect } from '@/hooks/useTurbineInspection';
import { useAnnotationComments, useAddAnnotationComment } from '@/hooks/useAnnotationComments';
import { useAuth } from '@/hooks/useAuth';
import { C } from '../TurbineDetail.styles';

// ─── Defect Detail Panel (Note/Root Cause/Next Step, Comments, Images) ───────
export function DefectDetailPanel({ defect }: { defect: TurbineDefect | null }) {
  const { role } = useAuth();
  const { t } = useLanguage();
  const isSupervisor = role === 'supervisor';
  const [zoomLevels, setZoomLevels] = useState<Record<number, number>>({});
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [showCommentPopover, setShowCommentPopover] = useState(false);
  const [commentText, setCommentText] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);

  const { data: dbComments = [] } = useAnnotationComments(defect?.id);
  const addComment = useAddAnnotationComment(defect?.id);

  if (!defect) return null;

  const handleZoom = (idx: number, direction: 'in' | 'out') => {
    setZoomLevels((prev) => {
      const current = prev[idx] ?? 1;
      const next = direction === 'in' ? Math.min(current + 0.25, 4) : Math.max(current - 0.25, 0.5);
      return { ...prev, [idx]: next };
    });
  };

  const handleDownloadJpeg = async (imgSrc: string, idx: number) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = imgSrc;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load image'));
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `defect-${defect.displayId}-image-${idx + 1}.jpeg`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        },
        'image/jpeg',
        0.92
      );
    } catch {
      window.open(imgSrc, '_blank');
    }
  };

  const openLightbox = (img: string) => {
    setLightboxZoom(1);
    setLightboxImg(img);
  };

  const panelCard: React.CSSProperties = {
    background: 'var(--color-neutral-0)',
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  };
  const labelSt: React.CSSProperties = { fontWeight: 700, fontSize: 12.5, color: '#333' };
  const valueSt: React.CSSProperties = { fontSize: 12.5, color: '#555', marginLeft: 4 };

  const comments = defect.comments ?? [];

  const handleSaveComment = () => {
    if (!commentText.trim()) return;
    addComment.mutate(commentText.trim(), {
      onSuccess: () => {
        setCommentText('');
        setShowCommentPopover(false);
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Note / Root Cause / Next Step */}
      <div style={panelCard}>
        {defect.notes && (
          <p style={{ margin: '0 0 8px', fontSize: 12.5 }}>
            <span style={labelSt}>Note:</span>
            <span style={valueSt}>{defect.notes}</span>
          </p>
        )}
        {defect.rootCause && (
          <p style={{ margin: '0 0 8px', fontSize: 12.5 }}>
            <span style={labelSt}>Root cause:</span>
            <span style={valueSt}>{defect.rootCause}</span>
          </p>
        )}
        {defect.nextStep && (
          <p style={{ margin: 0, fontSize: 12.5 }}>
            <span style={labelSt}>Next step:</span>
            <span style={valueSt}>{defect.nextStep}</span>
          </p>
        )}
        {!defect.notes && !defect.rootCause && !defect.nextStep && defect.description && (
          <p style={{ margin: 0, fontSize: 12.5 }}>
            <span style={labelSt}>Description:</span>
            <span style={valueSt}>{defect.description}</span>
          </p>
        )}
      </div>

      {/* Comments */}
      <div style={{ ...panelCard, position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 13, color: '#333' }}>{t('comments.title')}:</span>
          {!isSupervisor && (
          <div
            onClick={() => setShowCommentPopover(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', color: C.blue, fontSize: 12 }}
          >
            <Plus size={14} />
            <span>{t('button.add')}</span>
          </div>
          )}
        </div>
        {dbComments.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {dbComments.map((c) => (
              <div key={c.id} style={{ fontSize: 12, color: '#555', borderBottom: '1px solid #f0f0f0', paddingBottom: 6 }}>
                <span style={{ fontWeight: 600, color: '#333' }}>{c.authorName}</span>
                <span style={{ color: '#999', marginLeft: 6 }}>{new Date(c.createdAt).toLocaleDateString()}</span>
                <p style={{ margin: '4px 0 0', lineHeight: 1.4 }}>{c.text}</p>
              </div>
            ))}
          </div>
        ) : comments.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {comments.map((c, i) => (
              <div key={i} style={{ fontSize: 12, color: '#555', borderBottom: i < comments.length - 1 ? '1px solid #f0f0f0' : 'none', paddingBottom: 6 }}>
                <span style={{ fontWeight: 600, color: '#333' }}>{c.author}</span>
                <span style={{ color: '#999', marginLeft: 6 }}>{c.date}</span>
                <p style={{ margin: '4px 0 0', lineHeight: 1.4 }}>{c.text}</p>
              </div>
            ))}
          </div>
        ) : (
          <span style={{ fontSize: 12, color: C.muted }}>{t('general.noData')}</span>
        )}

        {/* Add Comment Popover */}
        {showCommentPopover && (
          <div
            ref={popoverRef}
            style={{
              position: 'absolute',
              top: 40,
              right: 0,
              zIndex: 100,
              background: 'var(--color-neutral-0)',
              borderRadius: 8,
              boxShadow: '0px 5px 5px -3px rgba(0,0,0,0.2), 0px 8px 10px 1px rgba(0,0,0,0.14), 0px 3px 14px 2px rgba(0,0,0,0.12)',
              padding: 16,
              minWidth: 300,
            }}
          >
            <p style={{ margin: '0 0 10px', fontWeight: 700, fontSize: 13, color: '#333' }}>{t('comments.new')}</p>
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={400}
              placeholder={t('comments.placeholder')}
              style={{
                width: '100%',
                minHeight: 80,
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                padding: 8,
                fontSize: 12,
                resize: 'vertical',
                outline: 'none',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button
                onClick={() => { setShowCommentPopover(false); setCommentText(''); }}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#E0E0E0',
                  color: '#333B46',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t('general.close')}
              </button>
              <button
                onClick={handleSaveComment}
                disabled={addComment.isPending || !commentText.trim()}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#5A8F5A',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: commentText.trim() ? 'pointer' : 'not-allowed',
                  opacity: addComment.isPending ? 0.6 : 1,
                }}
              >
                {addComment.isPending ? t('general.loading') : t('button.save')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Images */}
      {defect.images && defect.images.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', maxHeight: 700 }}>
          {defect.images.map((img, idx) => (
            <div key={idx} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden' }}>
              {/* Top-left: Fullscreen + Download */}
              <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 2, display: 'flex', gap: 6 }}>
                <button
                  title={t('turbineDetail.fullscreen')}
                  onClick={() => openLightbox(img)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.blue} strokeWidth="2.5">
                    <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
                  </svg>
                </button>
                <button
                  title={t('button.download')}
                  onClick={() => handleDownloadJpeg(img, idx)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.blue} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </button>
              </div>
              {/* Image with annotation overlay */}
              <div style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <img
                    src={img}
                    alt={`Defect ${defect.displayId} image ${idx + 1}`}
                    style={{
                      width: '100%',
                      height: 'auto',
                      display: 'block',
                      transform: `scale(${zoomLevels[idx] ?? 1})`,
                      transition: 'transform 0.2s',
                    }}
                  />
                  {/* Annotation overlay - same SVG logic as DefectCompareViewer */}
                  {idx === 0 && defect.annotX != null && defect.annotY != null && defect.annotW != null && defect.annotH != null && (() => {
                    const rad = (defect.annotAngle || 0) * (Math.PI / 180);
                    const halfW = defect.annotW! / 2;
                    const halfH = defect.annotH! / 2;
                    const startX = defect.annotX! - halfW * Math.cos(rad);
                    const startY = defect.annotY! - halfW * Math.sin(rad);
                    const endX = defect.annotX! + halfW * Math.cos(rad);
                    const endY = defect.annotY! + halfW * Math.sin(rad);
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
                    return (
                      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible', transform: `scale(${zoomLevels[idx] ?? 1})`, transformOrigin: 'center' }}>
                        <line x1={`${p1x}%`} y1={`${p1y}%`} x2={`${p2x}%`} y2={`${p2y}%`} stroke="#FF0000" strokeWidth="2.5" />
                        <line x1={`${p2x}%`} y1={`${p2y}%`} x2={`${p3x}%`} y2={`${p3y}%`} stroke="#FF0000" strokeWidth="2.5" />
                        <line x1={`${p3x}%`} y1={`${p3y}%`} x2={`${p4x}%`} y2={`${p4y}%`} stroke="#FF0000" strokeWidth="2.5" />
                        <line x1={`${p4x}%`} y1={`${p4y}%`} x2={`${p1x}%`} y2={`${p1y}%`} stroke="#FF0000" strokeWidth="2.5" />
                      </svg>
                    );
                  })()}
                </div>
              </div>
              {/* Zoom controls */}
              <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', zIndex: 2 }}>
                <button
                  onClick={() => handleZoom(idx, 'out')}
                  style={{ width: 28, height: 24, background: 'var(--color-neutral-0)', border: `1px solid ${C.blue}`, borderRadius: '4px 0 0 4px', borderRight: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >-</button>
                <button
                  onClick={() => handleZoom(idx, 'in')}
                  style={{ width: 28, height: 24, background: 'var(--color-neutral-0)', border: `1px solid ${C.blue}`, borderRadius: '0 4px 4px 0', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >+</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '90vw', height: '90vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img
              src={lightboxImg}
              alt="Defect fullscreen"
              style={{ width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${lightboxZoom})`, transition: 'transform 0.2s' }}
            />
            <div style={{ position: 'absolute', bottom: 16, right: 16, display: 'flex', gap: 8 }}>
              <button onClick={() => setLightboxZoom((z) => Math.max(z - 0.25, 0.5))} style={{ width: 32, height: 32, borderRadius: 4, border: '1px solid #fff', background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>-</button>
              <button onClick={() => setLightboxZoom((z) => Math.min(z + 0.25, 4))} style={{ width: 32, height: 32, borderRadius: 4, border: '1px solid #fff', background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>+</button>
            </div>
            <button onClick={() => setLightboxImg(null)} style={{ position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
