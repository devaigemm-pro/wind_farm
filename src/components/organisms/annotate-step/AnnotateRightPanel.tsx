import { C, rightPanelStyle, rightPanelInner, selectStyle, hubDiagramContainer, accordionStyle, accordionHeaderStyle, turbineInfoRow, changeBladeAccordionStyle, changeBladeBtn, saveVerticalBtnStyle } from '../AnnotateStep.styles';
import type { AnnotateVM } from './useAnnotateStep';

export function AnnotateRightPanel({ vm }: { vm: AnnotateVM }) {
  const { inspectionId, role, t, bladeSerials, selectedDefectBlade, changeBladeExpanded, setChangeBladeExpanded, comparisonExpanded, setComparisonExpanded, turbineInfoExpanded, setTurbineInfoExpanded, setShowBladeConfirm, verticalBlade, pendingVerticalBlade, setPendingVerticalBlade, turbineModel, turbinePower, turbineCommissioning, turbineInspections } = vm;
  return (
    <>
    {/* ═══ RIGHT PANEL ═══ */}
    <div style={rightPanelStyle}>
      <div style={rightPanelInner}>
        {/* ─── Comparison accordion ─── */}
        <div style={accordionStyle}>
          <button style={accordionHeaderStyle} onClick={() => setComparisonExpanded(!comparisonExpanded)}>
            <span style={{ fontSize: 14, fontWeight: 500, color: C.text }}>Comparison</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={C.muted} style={{ transform: comparisonExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
          </button>
          {comparisonExpanded && (
            <div style={{ padding: '0 16px 12px' }}>
              {turbineInspections.length === 0 ? (
                <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>No inspections found</p>
              ) : (
                turbineInspections.map((insp) => (
                  <div key={insp.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                    <input type="checkbox" style={{ width: 16, height: 16, accentColor: C.primary }} defaultChecked={insp.id === inspectionId} />
                    <span style={{ fontSize: 13, color: C.text, flex: 1 }}>
                      {insp.scheduled_date ? new Date(insp.scheduled_date).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </span>
                    <a href={`/inspections/${insp.id}/workflow?step=2`} target="_blank" rel="noopener noreferrer" style={{ color: C.primary, display: 'flex' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3z"/></svg>
                    </a>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* ─── Turbine Information accordion ─── */}
        <div style={accordionStyle}>
          <button style={accordionHeaderStyle} onClick={() => setTurbineInfoExpanded(!turbineInfoExpanded)}>
            <span style={{ fontSize: 14, fontWeight: 500, color: C.text }}>Turbine information</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={C.muted} style={{ transform: turbineInfoExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
          </button>
          {turbineInfoExpanded && (
            <div style={{ padding: '0 16px 12px' }}>
              <p style={turbineInfoRow}>Model: <b>{turbineModel}</b></p>
              <p style={turbineInfoRow}>Power: <b>{turbinePower}</b></p>
              <p style={turbineInfoRow}>Commissioning date: <b>{turbineCommissioning}</b></p>
            </div>
          )}
        </div>
      </div>

      {/* Change vertical blade accordion */}
      {role !== 'supervisor' && (
      <div style={changeBladeAccordionStyle}>
        <button style={changeBladeBtn} onClick={() => setChangeBladeExpanded(!changeBladeExpanded)}>
          <span style={{ fontSize: 14, color: C.text }}>Change vertical blade</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill={C.muted} style={{ transform: changeBladeExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><path d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
        </button>
        {changeBladeExpanded && (
          <div style={{ padding: '0 16px 16px' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <select style={{ ...selectStyle, flex: 1 }} value={pendingVerticalBlade} onChange={e => { setPendingVerticalBlade(e.target.value); }}>
                <option value="A">A{bladeSerials['A'] ? ` - ${bladeSerials['A']}` : ''}</option>
                <option value="B">B{bladeSerials['B'] ? ` - ${bladeSerials['B']}` : ''}</option>
                <option value="C">C{bladeSerials['C'] ? ` - ${bladeSerials['C']}` : ''}</option>
              </select>
              <button style={saveVerticalBtnStyle} onClick={() => setShowBladeConfirm(true)}>{t('button.save')}</button>
            </div>
            <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>
              {t('annotate.bladeOrderCW')}<b> {t('annotate.clockwise')}</b>
            </p>
          </div>
        )}
      </div>
      )}

      {/* Turbine Hub Diagram */}
      <div style={hubDiagramContainer}>
        <div style={{ margin: '0 auto', position: 'relative' }}>
          <svg width="147" height="140" viewBox="0 0 98 93" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M43.9217 49.1806C44.0764 50.1206 43.9217 54.5387 43.9217 54.5387C43.9217 54.5387 44.4631 55.0557 47.0155 55.0557C49.5679 55.0557 50.032 54.5387 50.032 54.5387C50.032 54.5387 50.264 1.52972 50.264 1.38138C50.264 1.23304 50.1094 0.958366 49.7226 1.00536C49.3359 1.05236 49.3359 1.14637 49.1812 1.56937C49.0265 1.99237 48.021 7.5854 45.4686 21.7325C42.9161 35.8796 41.524 38.6996 42.1428 42.5536C43.3421 46.8776 43.767 48.2406 43.9217 49.1806Z" fill={selectedDefectBlade === verticalBlade ? C.primary : '#EDEDED'} stroke="black" strokeWidth="1.5"/>
            <path d="M54.3899 57.1826C53.4985 56.8466 49.7498 54.5036 49.7498 54.5036C49.7498 54.5036 49.0313 54.714 47.7551 56.9244C46.4789 59.1349 46.6946 59.7953 46.6946 59.7953C46.6946 59.7953 92.4857 86.5007 92.6142 86.5749C92.7426 86.649 93.0578 86.6524 93.2105 86.294C93.3632 85.9356 93.2818 85.8886 92.9928 85.5431C92.7038 85.1976 88.3628 81.5304 77.3873 72.2463C66.4118 62.9623 64.6657 60.3467 61.0186 58.9555C56.6742 57.8322 55.2814 57.5187 54.3899 57.1826Z" fill={(() => { const blades = ['A','B','C']; const idx = Math.max(0, blades.indexOf(verticalBlade)); return selectedDefectBlade === blades[(idx + 1) % 3] ? C.primary : '#EDEDED'; })()} stroke="black" strokeWidth="1.5"/>
            <path d="M43.7069 62.4702C44.3764 61.7926 48.0416 59.3209 48.0416 59.3209L44.4501 54.3775C44.4501 54.3775 1.42855 85.3477 1.30853 85.4349C1.18852 85.5221 1.05723 85.8087 1.32257 86.0939C1.58791 86.3792 1.66396 86.3239 2.09711 86.2004C2.53025 86.077 7.64609 83.6029 20.5916 77.3524C33.5371 71.1019 36.6369 70.5706 39.3911 67.8047C42.1844 64.2929 43.0373 63.1479 43.7069 62.4702Z" fill={(() => { const blades = ['A','B','C']; const idx = Math.max(0, blades.indexOf(verticalBlade)); return selectedDefectBlade === blades[(idx + 2) % 3] ? C.primary : '#EDEDED'; })()} stroke="black" strokeWidth="1.5"/>
            <circle cx="46.9366" cy="57.0105" r="3.93249" fill="#D9D9D9" stroke="black"/>
          </svg>
          <div style={{ position: 'absolute', top: '-8%', left: '50%', transform: 'translateX(-50%)' }}>
            <p style={{ fontSize: 11, whiteSpace: 'nowrap', textAlign: 'center', margin: 0 }}>
              {verticalBlade} - {bladeSerials[verticalBlade] || ''}
            </p>
          </div>
          <div style={{ position: 'absolute', top: '92%', left: '-10%' }}>
            <p style={{ fontSize: 11, whiteSpace: 'nowrap', textAlign: 'center', margin: 0 }}>
              {(() => { const blades = ['A','B','C']; const idx = Math.max(0, blades.indexOf(verticalBlade)); const lb = blades[(idx + 2) % 3]!; return `${lb} - ${bladeSerials[lb] || ''}`; })()}
            </p>
          </div>
          <div style={{ position: 'absolute', top: '92%', right: '-10%' }}>
            <p style={{ fontSize: 11, whiteSpace: 'nowrap', textAlign: 'center', margin: 0 }}>
              {(() => { const blades = ['A','B','C']; const idx = Math.max(0, blades.indexOf(verticalBlade)); const rb = blades[(idx + 1) % 3]!; return `${rb} - ${bladeSerials[rb] || ''}`; })()}
            </p>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
