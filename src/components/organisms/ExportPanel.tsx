import { useState, useMemo, useEffect } from 'react';
import { FileDown, Download, ChevronDown, ChevronUp } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { savePdfBlob, getPdfBlob } from '@/utils/pdfStorage';
import type { ResultsDefect } from '@/types';
import type { jsPDF as JsPDF } from 'jspdf';
import {   generateXLSX } from './export-panel/exportAssets';
import { panelStyle, panelTitleStyle, fieldRowStyle, fieldLabelStyle, selectStyle, switchRowStyle, switchTrackStyle, switchThumbStyle, switchLabelStyle, accordionStyle, accordionHeaderStyle, accordionTitleStyle, accordionContentStyle, buttonGroupStyle, groupBtnStyle, groupBtnActiveStyle, categoryRowStyle, categoryLabelStyle, categoryCountStyle, checkboxStyle, typeGridStyle, typeLabelStyle, typeTextStyle, sectionDividerStyle, sectionDividerTextStyle, actionRowStyle, generatePdfBtnStyle, downloadPdfBtnStyle, downloadCsvBtnStyle, reportInfoStyle, csvNoteStyle, errorStyle } from './export-panel/exportPanelStyles';
import { generateInspectionPdf } from './export-panel/generateInspectionPdf';

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
type JsPDFWithAutoTable = JsPDF & { lastAutoTable?: { finalY: number } };

export interface ExportPanelProps {
  inspectionId: string;
  defects: ResultsDefect[];
  turbineName: string;
  windFarmName: string;
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  inline?: boolean;
  existingReport?: { storagePath: string; generatedAt?: string; generatedBy?: string } | null;
  blades?: { position: string; serialNumber: string; id: string }[];
  bladeLength?: number;
  inspectionDate?: string;
  windFarmCoords?: { lat: number; lon: number } | null;
  windFarmId?: string;
  turbineId?: string;
  campaignId?: string;
}

export function ExportPanel({
  inspectionId,
  defects,
  turbineName,
  windFarmName,
  open,
  onClose,
  inline,
  blades,
  bladeLength,
  inspectionDate,
  windFarmCoords,
  windFarmId,
  turbineId,
  campaignId: _campaignId,
}: ExportPanelProps) {
  const [language, setLanguage] = useState<'en' | 'es'>('es');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [resolvedFilter, setResolvedFilter] = useState<'all' | 'resolved' | 'unresolved'>('all');
  const [selectedCategories, setSelectedCategories] = useState<Set<number>>(
    new Set([1, 2, 3, 4, 5]),
  );
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set());
  const [typesInitialized, setTypesInitialized] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingXlsx, setIsGeneratingXlsx] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [lastGeneratedAt, setLastGeneratedAt] = useState<string | null>(null);
  // Storage path of a PREVIOUSLY generated report (persisted in the `report`
  // table). When present, the "Download PDF" button is shown from mount — even
  // across sessions/users — without needing to regenerate.
  const [previousReportPath, setPreviousReportPath] = useState<string | null>(null);

  // Cleanup blob URL on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  // On mount, check whether a report already exists for this inspection in the
  // `report` table (Supabase). If so, expose the "Download PDF" button using the
  // most recent record's storage_path (ignoring 'pending/' uploads that failed).
  useEffect(() => {
    if (!inspectionId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('report')
          .select('storage_path, generated_at')
          .eq('reference_id', inspectionId)
          .eq('type', 'inspection')
          .order('generated_at', { ascending: false });
        if (cancelled || !data) return;
        const latest = data
          .find((r) => !!r.storage_path && !r.storage_path.startsWith('pending/'));
        if (latest?.storage_path) {
          setPreviousReportPath(latest.storage_path);
          if (latest.generated_at) {
            setLastGeneratedAt(new Date(latest.generated_at).toLocaleString());
          }
        }
      } catch { /* ignore — button simply won't appear */ }
    })();
    return () => { cancelled = true; };
  }, [inspectionId]);

  // Sections collapsed state
  const [resolvedOpen, setResolvedOpen] = useState(true);
  const [categoryOpen, setCategoryOpen] = useState(true);
  const [typeOpen, setTypeOpen] = useState(true);

  // Compute available categories and types from defects
  const { categoryCounts, availableTypes } = useMemo(() => {
    const catCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const types = new Set<string>();
    for (const d of defects) {
      catCounts[d.severity] = (catCounts[d.severity] || 0) + 1;
      types.add(d.type);
    }
    return { categoryCounts: catCounts, availableTypes: Array.from(types).sort() };
  }, [defects]);

  // Initialize selectedTypes once when availableTypes are computed
  if (!typesInitialized && availableTypes.length > 0) {
    setSelectedTypes(new Set(availableTypes));
    setTypesInitialized(true);
  }

  const toggleCategory = (cat: number) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const toggleType = (type: string) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const handleGeneratePDF = () =>
    generateInspectionPdf({
      inspectionId, defects, turbineName, windFarmName, blades, bladeLength, inspectionDate, windFarmCoords, windFarmId, turbineId,
      language, includeDetails, resolvedFilter, selectedCategories, selectedTypes, pdfBlobUrl,
      setGenerateError, setIsGenerating, setLastGeneratedAt, setPdfBlobUrl, setPreviousReportPath,
    });

  const handleDownloadPDF = async () => {
    // Prefer the freshly generated blob from the current session.
    if (pdfBlobUrl) {
      // Open PDF in a new browser tab so clicks on links inside (e.g. Google Maps)
      // navigate that tab — not the main app tab
      window.open(pdfBlobUrl, '_blank');
      return;
    }
    // Otherwise download a PREVIOUSLY generated report persisted in Supabase.
    // The `reports` bucket is PRIVATE → use a signed URL instead of a public one.
    if (previousReportPath) {
      const { data } = await supabase.storage
        .from('reports')
        .createSignedUrl(previousReportPath, 3600);
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank');
        return;
      }
    }
    // Last-resort fallback: a blob cached in IndexedDB for this inspection.
    try {
      const blob = await getPdfBlob(inspectionId);
      if (blob) window.open(URL.createObjectURL(blob), '_blank');
    } catch { /* ignore */ }
  };

  const handleDownloadCSV = async () => {
    setIsGeneratingXlsx(true);
    try {
      const blob = await generateXLSX(defects, windFarmName, turbineName, includeDetails);
      // Save XLSX to IndexedDB for retrieval from CampaignResults
      if (blob) {
        try { await savePdfBlob(`xlsx-${inspectionId}`, blob); } catch { /* ignore */ }
      }
    } finally {
      setIsGeneratingXlsx(false);
    }
  };

  if (!open) return null;

  const wrapperContent = (
    <div style={inline ? { padding: 20 } : panelStyle} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={panelTitleStyle}>Filter defects and export to PDF &amp; XLSX</h3>
        {!inline && <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#666', padding: 4 }}>&times;</button>}
      </div>

        {/* Language select */}
        <div style={fieldRowStyle}>
          <label style={fieldLabelStyle}>Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'es')}
            style={selectStyle}
          >
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </div>

        {/* Include details switch */}
        <div
          style={switchRowStyle}
          onClick={() => setIncludeDetails(!includeDetails)}
          role="switch"
          aria-checked={includeDetails}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIncludeDetails(!includeDetails);
            }
          }}
        >
          <div style={{ ...switchTrackStyle, backgroundColor: includeDetails ? '#5A8F5A' : '#CCC' }}>
            <div style={{ ...switchThumbStyle, left: includeDetails ? '18px' : '2px' }} />
          </div>
          <span style={switchLabelStyle}>Include defects details and photos</span>
        </div>

        {/* Resolved status accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setResolvedOpen(!resolvedOpen)}>
            <span style={accordionTitleStyle}>Resolved status</span>
            {resolvedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {resolvedOpen && (
            <div style={accordionContentStyle}>
              <div style={buttonGroupStyle}>
                {(['all', 'resolved', 'unresolved'] as const).map((value) => (
                  <button
                    key={value}
                    style={{
                      ...groupBtnStyle,
                      ...(resolvedFilter === value ? groupBtnActiveStyle : {}),
                    }}
                    onClick={() => setResolvedFilter(value)}
                  >
                    {value === 'all' ? 'All' : value === 'resolved' ? 'Only resolved' : 'Only unresolved'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setCategoryOpen(!categoryOpen)}>
            <span style={accordionTitleStyle}>Category</span>
            {categoryOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {categoryOpen && (
            <div style={accordionContentStyle}>
              <div style={categoryRowStyle}>
                {[1, 2, 3, 4, 5].map((cat) => {
                  const count = categoryCounts[cat] || 0;
                  const disabled = count === 0;
                  const checked = selectedCategories.has(cat);
                  return (
                    <label
                      key={cat}
                      style={{
                        ...categoryLabelStyle,
                        opacity: disabled ? 0.4 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked && !disabled}
                        disabled={disabled}
                        onChange={() => !disabled && toggleCategory(cat)}
                        style={checkboxStyle}
                      />
                      <span>{cat}</span>
                      <span style={categoryCountStyle}>({count})</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Type accordion */}
        <div style={accordionStyle}>
          <div style={accordionHeaderStyle} onClick={() => setTypeOpen(!typeOpen)}>
            <span style={accordionTitleStyle}>Type</span>
            {typeOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
          {typeOpen && (
            <div style={accordionContentStyle}>
              <div style={typeGridStyle}>
                {availableTypes.map((type) => (
                  <label key={type} style={typeLabelStyle}>
                    <input
                      type="checkbox"
                      checked={selectedTypes.has(type)}
                      onChange={() => toggleType(type)}
                      style={checkboxStyle}
                    />
                    <span style={typeTextStyle}>{type}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PDF Section */}
        <div style={sectionDividerStyle}>
          <span style={sectionDividerTextStyle}>PDF</span>
        </div>

        {generateError && <div style={errorStyle}>{generateError}</div>}

        <div style={actionRowStyle}>
          <button
            style={generatePdfBtnStyle}
            onClick={handleGeneratePDF}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                Generating...
              </>
            ) : (
              <>
                <FileDown size={14} />
                Generate PDF
              </>
            )}
          </button>

          {(pdfBlobUrl || previousReportPath) && (
            <button style={downloadPdfBtnStyle} onClick={handleDownloadPDF}>
              <Download size={14} />
              PDF
            </button>
          )}
        </div>

        {lastGeneratedAt && (
          <p style={reportInfoStyle}>
            Last generated on {lastGeneratedAt}
          </p>
        )}

        {/* XLSX Section */}
        <div style={sectionDividerStyle}>
          <span style={sectionDividerTextStyle}>XLSX</span>
        </div>

        <div style={actionRowStyle}>
          <button style={downloadCsvBtnStyle} onClick={handleDownloadCSV} disabled={isGeneratingXlsx}>
            {isGeneratingXlsx ? (
              <>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                Generating...
              </>
            ) : (
              <>
                <Download size={14} />
                XLSX
              </>
            )}
          </button>
        </div>
        <p style={csvNoteStyle}>Filters do not apply to XLSX</p>
      </div>
  );
  
  if (inline) return wrapperContent;

  return (
    <>
      {wrapperContent}
    </>
  );
}

