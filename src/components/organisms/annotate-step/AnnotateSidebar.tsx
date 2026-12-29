import { C, sidebarStyle, sidebarInner, fastForwardRow, switchLabel, switchInput, switchTrack, switchTrackActive, switchThumb, switchThumbActive, dividerStyle, progressBarBg, progressBarFill, buttonGroupStyle, btnGroupItem, btnGroupItemActive, categoryBtnStyle, categoryAvatar, thumbnailsContainer, thumbnailGroupTitle, thumbnailGrid, thumbnailItem, annotBadgeStyle, tagBadgeStyle } from '../AnnotateStep.styles';
import type { AnnotateVM } from './useAnnotateStep';

export function AnnotateSidebar({ vm }: { vm: AnnotateVM }) {
  const { t, taggedPhotos, fastForward, setFastForward, selectedBlades, selectedFaces, selectedThumbnail, categoryFilter, setCategoryFilter, thumbnailAnnotations, groupedThumbnails, annotsCount, taggedCount, unseenCount, reviewProgress, handleThumbnailSelect, toggleBlade, toggleFace } = vm;
  return (
    <>
    {/* ═══ LEFT SIDEBAR ═══ */}
    <div style={sidebarStyle}>
      <div style={sidebarInner}>
        {/* Fast forward mode toggle */}
        <div style={fastForwardRow}>
          <span style={{ fontSize: 13, color: C.text }}>{t('annotate.fastForwardMode')}</span>
          <label style={switchLabel}>
            <input
              type="checkbox"
              checked={fastForward}
              onChange={() => setFastForward(!fastForward)}
              style={switchInput}
            />
            <span style={fastForward ? switchTrackActive : switchTrack}>
              <span style={fastForward ? switchThumbActive : switchThumb} />
            </span>
          </label>
        </div>

        <hr style={dividerStyle} />

        {/* Review progress */}
        <div style={{ padding: '8px 16px' }}>
          <p style={{ fontSize: 13, color: C.text, margin: '0 0 6px' }}>
            Review progress: <strong>{reviewProgress}%</strong>
          </p>
          <div style={progressBarBg}>
            <div style={{ ...progressBarFill, width: `${reviewProgress}%` }} />
          </div>
        </div>

        <hr style={dividerStyle} />

        {/* Blade filters */}
        <div style={{ padding: '8px 16px' }}>
          <div style={buttonGroupStyle}>
            {['A', 'B', 'C'].map((blade, idx) => (
              <button
                key={blade}
                onClick={() => toggleBlade(blade)}
                style={{
                  ...btnGroupItem,
                  ...(selectedBlades.has(blade) ? btnGroupItemActive : {}),
                  borderRadius: idx === 0 ? '4px 0 0 4px' : idx === 2 ? '0 4px 4px 0' : 0,
                  marginLeft: idx === 0 ? 0 : -1,
                }}
              >
                {blade}
              </button>
            ))}
          </div>

          {/* Edge/Face filters */}
          <div style={{ ...buttonGroupStyle, marginTop: 8 }}>
            {['SS', 'PS', 'LE', 'TE'].map((face, idx) => (
              <button
                key={face}
                onClick={() => toggleFace(face)}
                style={{
                  ...btnGroupItem,
                  ...(selectedFaces.has(face) ? btnGroupItemActive : {}),
                  borderRadius: idx === 0 ? '4px 0 0 4px' : idx === 3 ? '0 4px 4px 0' : 0,
                  marginLeft: idx === 0 ? 0 : -1,
                }}
              >
                {face}
              </button>
            ))}
          </div>

          {/* Blade SVG shapes - horizontal layout like SkyVisor original */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, marginLeft: 4 }}>
            <svg width="72" height="24" viewBox="0 0 168 55" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ cursor: 'pointer' }}>
              <g clipPath="url(#clipBlade1)">
                <path id="blade1" d="M6.89214 13.7447C8.25187 13.7447 42.6982 14.1965 54.4825 14.1965C66.2668 14.1965 121.109 3.80594 121.109 3.80594C121.109 3.80594 130.627 1.54704 139.692 1.09524C143.123 0.92428 152.884 0.99612 161.5 1.21402C161.5 1.21402 167 14.5002 167 27.5002C167 40.5002 161.5 53.7715 161.5 53.7715C73.9018 53.484 6.17695 53.2092 5.53242 53.0486M6.89214 13.7447C5.53242 13.7447 0.999998 18.7142 0.999999 32.719C1 46.7238 3.71945 52.5968 5.53242 53.0486M6.89214 13.7447C6.89214 13.7447 12.331 16.0036 12.331 32.719C12.331 49.4344 5.53242 53.0486 5.53242 53.0486" stroke="black" fill={selectedFaces.has('SS') ? C.primary : 'none'}/>
              </g>
              <defs>
                <clipPath id="clipBlade1"><rect y="55" width="55" height="168" transform="rotate(-90 0 55)" fill="white"/></clipPath>
              </defs>
            </svg>
            <svg width="72" height="24" viewBox="0 0 170 55" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ cursor: 'pointer' }}>
              <g clipPath="url(#clipBlade2)">
                <path id="blade2" d="M36.8 3.8051C25.956 2.3905 20.03 1.9981 10.966 1.5463C8.33948 1.41537 5.01498 1.30217 1.5 1.21328C1.5 1.21328 7 11 7 28C7 45 1.5 53.7707 1.5 53.7707C76.6422 54.0174 166.408 54.2733 241 54.4746C241 54.4746 243.5 48.9995 243.5 40.9995C243.5 32.9995 239.853 28.2006 239.853 28.2006C237.587 28.2006 159.629 19.617 157.363 19.1653C155.097 18.7135 73.966 8.3228 73.966 8.3228C73.966 8.3228 47.645 5.2198 36.8 3.8051Z" stroke="black" fill={selectedFaces.has('PS') ? C.primary : 'none'}/>
              </g>
              <defs>
                <clipPath id="clipBlade2"><rect y="55" width="55" height="170" transform="rotate(-90 0 55)" fill="white"/></clipPath>
              </defs>
            </svg>
            <svg width="76" height="24" viewBox="0 0 179 55" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ cursor: 'pointer' }}>
              <g clipPath="url(#clipBlade3)">
                <path id="blade3" d="M 170.90919,46.1753 C 166.37503,45.2718 4.1991862,21.780677 1.9326071,21.780677 c 0,0 0.6240202,8.584816 0.6240202,17.084816 0,8.5 0.398657,14.134507 0.398657,14.134507 L 154.58802,53.8554 c 12.69424,0 21.76156,0.9036 23.12191,-1.807 1.35934,-2.7107 -2.26758,-4.9695 -6.80074,-5.8731 z" stroke="black" fill={selectedFaces.has('LE') || selectedFaces.has('TE') ? C.primary : 'none'}/>
              </g>
              <defs>
                <clipPath id="clipBlade3"><rect y="55" width="55" height="179" transform="rotate(-90 0 55)" fill="white"/></clipPath>
              </defs>
            </svg>
          </div>

          {/* Category filter buttons - SkyVisor style */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <CategoryBtn label={t('annotate.unseen')} count={unseenCount} color="#9E9E9E" active={categoryFilter === 'unseen'} onClick={() => setCategoryFilter(categoryFilter === 'unseen' ? null : 'unseen')} />
              <CategoryBtn label={t('annotate.tagged')} count={taggedCount} color="#FFEB3B" active={categoryFilter === 'tagged'} onClick={() => setCategoryFilter(categoryFilter === 'tagged' ? null : 'tagged')} />
            </div>
            <CategoryBtn label={t('annotate.annots')} count={annotsCount} color="#F44336" active={categoryFilter === 'annots'} onClick={() => setCategoryFilter(categoryFilter === 'annots' ? null : 'annots')} />
          </div>
        </div>

        <hr style={dividerStyle} />

        {/* Thumbnails grid */}
        <div style={thumbnailsContainer}>
          {Object.entries(groupedThumbnails).map(([group, thumbs]) => (
            <div key={group}>
              <p style={thumbnailGroupTitle}>{group}</p>
              <div style={thumbnailGrid}>
                {thumbs.map(t => (
                  <div
                    key={t.id}
                    id={`thumb-${t.id}`}
                    onClick={() => handleThumbnailSelect(t.id)}
                    style={{
                      ...thumbnailItem,
                      border: selectedThumbnail === t.id ? `3px solid ${C.selected}` : '3px solid transparent',
                    }}
                  >
                    <img
                      src={t.src}
                      alt="thumbnail"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 2 }}
                      loading="lazy"
                      draggable={false}
                    />
                    {(thumbnailAnnotations[t.id] ?? 0) > 0 && (
                      <div style={annotBadgeStyle}>{thumbnailAnnotations[t.id]}</div>
                    )}
                    {taggedPhotos.has(t.id) && (
                      <div style={tagBadgeStyle} />
                    )}
                  </div>
                ))}
              </div>
              <hr style={{ border: 'none', borderTop: `1px solid ${C.borderLight}`, margin: '8px 0' }} />
            </div>
          ))}
        </div>
      </div>
    </div>
    </>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────
export function CategoryBtn({ label, count, color, active, onClick }: { label: string; count: number; color: string; active: boolean; onClick: () => void }) {
  const colorClass = color === '#9E9E9E' ? 'preserve-bg--grey' : color === '#FFEB3B' ? 'preserve-bg--yellow' : 'preserve-bg--red';
  return (
    <button onClick={onClick} style={{
      ...categoryBtnStyle,
      borderColor: active ? C.primary : C.borderLight,
      background: active ? C.primaryLight : 'var(--color-neutral-0)',
    }}>
      <div className={`preserve-bg ${colorClass}`} style={{ ...categoryAvatar, background: color }}>{count}</div>
      <span style={{ fontSize: 12, fontWeight: 600, color: active ? C.primary : C.text, textTransform: 'uppercase' as const }}>{label}</span>
    </button>
  );
}
