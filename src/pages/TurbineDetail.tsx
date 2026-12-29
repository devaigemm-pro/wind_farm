import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Info, CheckCircle, BarChart3, ListFilter, FileDown, Share2, ArrowLeft, Check } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid } from 'recharts';
import { useLanguage } from '@/components/design-system';
import { BladesDiagram } from '@/components/organisms/BladesDiagram';
import { ExportPanel } from '@/components/organisms/ExportPanel';
import { SharePopover } from '@/components/molecules/SharePopover';
import { useTurbineInspection, type TurbineDefect } from '@/hooks/useTurbineInspection';
import { useMultiAnnotations, useCampaignInspectionIds, usePhotoBladeMap } from '@/hooks/useAnnotations';
import { useAuth } from '@/hooks/useAuth';
import { useInspectionPhotos, getPhotoPublicUrl } from '@/hooks/useInspectionPhotos';
import { useDefects } from '@/hooks/useDefects';
import { useTurbineDefects } from '@/hooks/useWindFarmDetail';
import type { ResultsDefect } from '@/types';
import { C, page, toolbarRow, toolbarLeftSt, toolbarCenterSt, toolbarRightSt, breadcrumbSt, bcLinkSt, bcSepSt, phaseBtnNormal, phaseBtnActive, phaseLabelNormal, phaseLabelActive, topBar, infoDot, tabRow, tabBtn, tabActive, body, col1, col2, col3, card, cardTitle, conclText, planBtn, requestQuoteBtn, counterCard, counterCardText, conclusionCard, filterSelect, catRow, catCell } from './TurbineDetail.styles';
import { deriveBladeFace } from './turbine-detail/bladeFace';
import { Donut } from './turbine-detail/Donut';
import { OverviewTable } from './turbine-detail/OverviewTable';
import { DetailsTable } from './turbine-detail/DetailsTable';
import { DefectDetailPanel } from './turbine-detail/DefectDetailPanel';

// ─── Palette (matches reference) ─────────────────────────────────────────────

export interface TurbineDetailProps {
  shared?: boolean;
  embedded?: boolean;
  embeddedTurbineId?: string;
  embeddedInspectionId?: string;
  embeddedCampaignId?: string | null;
}

export function TurbineDetail({ shared = false, embedded = false, embeddedTurbineId, embeddedInspectionId, embeddedCampaignId }: TurbineDetailProps) {
  const { windFarmId, turbineId: urlTurbineId } = useParams<{ windFarmId: string; turbineId: string }>();
  const [searchParams] = useSearchParams();
  const turbineId = embeddedTurbineId || urlTurbineId;
  const filterInspectionId = embeddedInspectionId || searchParams.get('inspectionId');
  const filterCampaignId = embeddedCampaignId !== undefined ? embeddedCampaignId : searchParams.get('campaignId');
  const navigate = useNavigate();
  const { role } = useAuth();
  const { t } = useLanguage();
  const isSharedView = shared;
  const { data: inspectionData, isLoading } = useTurbineInspection(turbineId ?? '');

  // Fetch ALL inspection IDs for this turbine (blade path + direct path)
  // This is independent of useTurbineInspection to ensure annotations are always loaded
  const { data: allTurbineInspIds = [], isLoading: turbineInspIdsLoading } = useQuery({
    queryKey: ['all-turbine-inspections', turbineId],
    queryFn: async () => {
      if (!turbineId) return [];
      const { supabase } = await import('@/lib/supabase');
      // Get blades
      const { data: blades } = await supabase.from('blade').select('id').eq('turbine_id', turbineId);
      const bladeIds = (blades ?? []).map((b: { id: string }) => b.id);
      
      // Get inspections via blade_id
      const { data: bladeInsps } = bladeIds.length > 0
        ? await supabase.from('inspection').select('id').in('blade_id', bladeIds)
        : { data: [] };
      
      // Get inspections via turbine_id direct
      const { data: directInsps } = await supabase.from('inspection').select('id').in('turbine_id', [turbineId]);
      
      const idSet = new Set<string>();
      for (const i of (bladeInsps ?? [])) idSet.add(i.id);
      for (const i of (directInsps ?? [])) idSet.add(i.id);
      return Array.from(idSet);
    },
    enabled: !!turbineId,
    staleTime: 5 * 60 * 1000,
  });

  // Get inspection IDs for the specific campaign (when coming from workflow)
  const { data: campaignInspIds = [] } = useCampaignInspectionIds(filterCampaignId);

  // Determine which inspections to load annotations for:
  // - If campaignId is provided, load ALL inspections from that campaign (all blades)
  // - If only inspectionId, use that as fallback
  // - Otherwise, load all of the turbine
  const annotationInspectionIds = useMemo(() => {
    if (filterCampaignId && campaignInspIds.length > 0) {
      return campaignInspIds;
    }
    // Use ALL inspections for this turbine (independent query, both paths)
    if (allTurbineInspIds.length > 0) {
      if (filterInspectionId && !allTurbineInspIds.includes(filterInspectionId)) {
        return [...allTurbineInspIds, filterInspectionId];
      }
      return allTurbineInspIds;
    }
    // Fallback: use inspectionData or just the filter ID
    const turbineInspIds = inspectionData?.inspectionIds ?? [];
    if (turbineInspIds.length > 0) {
      if (filterInspectionId && !turbineInspIds.includes(filterInspectionId)) {
        return [...turbineInspIds, filterInspectionId];
      }
      return turbineInspIds;
    }
    if (filterInspectionId) {
      return [filterInspectionId];
    }
    return [];
  }, [filterCampaignId, campaignInspIds, filterInspectionId, allTurbineInspIds, inspectionData]);

  const { data: dbAnnotations = [], isLoading: annotationsLoading } = useMultiAnnotations(annotationInspectionIds);

  // Load photo → blade_id (fast, no signed URLs — unblocks blade diagram)
  const { data: photoBladeRawMap = {}, isLoading: photoMapsLoading } = usePhotoBladeMap(filterCampaignId);

  // Load inspection photos for viewer-quality URLs (same source as ANNOTATE step)
  const { data: inspectionPhotos = [] } = useInspectionPhotos(filterCampaignId, null);

  // Build photo.id → full resolution URL map from loaded inspection photos
  const photoPathMap = useMemo<Record<string, string>>(() => {
    if (inspectionPhotos.length === 0) return {};
    const map: Record<string, string> = {};
    for (const photo of inspectionPhotos) {
      map[photo.id] = getPhotoPublicUrl(photo.storagePath, 'full');
    }
    return map;
  }, [inspectionPhotos]);

  // Build photo.id → distance metadata for root distance calculation
  const photoDistMap = useMemo<Record<string, { brd: number | null; dtb: number | null }>>(() => {
    const map: Record<string, { brd: number | null; dtb: number | null }> = {};
    for (const photo of inspectionPhotos) {
      map[photo.id] = { brd: photo.bladeRootDistance, dtb: photo.distanceToBlade };
    }
    return map;
  }, [inspectionPhotos]);

  // Map DB annotations to TurbineDefect format
  // Wait for photoBladeMap when campaignId is present to avoid flash of all defects on blade A
  const annotationDefects = useMemo<TurbineDefect[]>(() => {
    if (!dbAnnotations || dbAnnotations.length === 0) return [];
    if (photoMapsLoading) return [];
    // Wait for inspectionData.blades to be available (needed for blade letter derivation)
    if (!inspectionData?.blades || inspectionData.blades.length === 0) return [];
    const inspToBladeMap = inspectionData?.inspectionToBladePosition ?? {};

    // Build blade_id (UUID) → position letter lookup from inspectionData.blades
    const bladeIdToLetter: Record<string, string> = {};
    if (inspectionData?.blades) {
      for (const b of inspectionData.blades) {
        bladeIdToLetter[b.id] = b.position; // position is already 'A', 'B', 'C'
      }
    }

    // Fallback: if inspectionData is null but we have photoBladeRawMap with blade_ids,
    // try to derive position from the order of unique blade_ids (1=A, 2=B, 3=C)
    if (Object.keys(bladeIdToLetter).length === 0 && Object.keys(photoBladeRawMap).length > 0) {
      const uniqueBladeIds = [...new Set(Object.values(photoBladeRawMap))];
      const posLetters = ['A', 'B', 'C'];
      uniqueBladeIds.forEach((bid, idx) => {
        if (idx < 3) bladeIdToLetter[bid] = posLetters[idx]!;
      });
    }

    const counters: Record<string, number> = {};
    return dbAnnotations.map((a) => {
      // Derive blade: photo blade_id → letter (most reliable for multi-blade inspections)
      const photoBladeId = photoBladeRawMap[a.thumbnailId];
      const bladeFromPhoto = photoBladeId ? bladeIdToLetter[photoBladeId] : undefined;
      const rawBlade = bladeFromPhoto || inspToBladeMap[a.inspectionId] || deriveBladeFace(a.thumbnailId).blade;
      const blade = rawBlade === '?' ? 'A' : rawBlade;
      // Use saved side field (from annotation), with fallback
      const face = a.side || (deriveBladeFace(a.thumbnailId).face !== '?' ? deriveBladeFace(a.thumbnailId).face : 'LE');
      counters[blade] = (counters[blade] || 0) + 1;
      const displayId = `${blade}${counters[blade]}`;
      return {
        id: a.id,
        displayId,
        type: a.type,
        cat: a.category,
        blade,
        side: face,
        root: (() => {
          const pd = photoDistMap[a.thumbnailId];
          if (pd && pd.brd != null) {
            const dtb = pd.dtb || 5;
            const vertCov = 2 * dtb * Math.tan((56.7 * Math.PI / 180) / 2) / 6;
            return Math.round((pd.brd + (a.y / 100) * vertCov) * 10) / 10;
          }
          return Math.round(a.y * 0.43 * 10) / 10;
        })(),
        size: `${Math.round(a.w)} x ${Math.round(a.h)}`,
        description: a.note,
        resolved: false,
        images: photoPathMap[a.thumbnailId] ? [photoPathMap[a.thumbnailId]!] : [],
        notes: a.note,
        rootCause: a.rootCause,
        nextStep: a.nextStep,
        comments: [],
        annotX: a.x,
        annotY: a.y,
        annotW: a.w,
        annotH: a.h,
        annotAngle: a.angle ?? 0,
      };
    });
  }, [dbAnnotations, inspectionData, photoBladeRawMap, photoPathMap, filterCampaignId, photoMapsLoading]);

  const [tab, setTab] = useState<'statistics' | 'details'>(() => {
    return searchParams.get('tab') === 'details' ? 'details' : 'statistics';
  });
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(() => {
    return searchParams.get('defectId') || null;
  });
  const [resolvedMap, setResolvedMap] = useState<Record<string, boolean>>({});
  const [filterType, setFilterType] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterBlade, setFilterBlade] = useState<string>('');
  const [filterSide, setFilterSide] = useState<string>('');
  const [exportAnchorEl, setExportAnchorEl] = useState<HTMLElement | null>(null);
  const exportOpen = Boolean(exportAnchorEl);
  const [shareAnchor, setShareAnchor] = useState<HTMLElement | null>(null);

  // Use defects source:
  // - When coming from workflow (campaignId present), use ONLY annotations that are confirmed as defects
  //   (have a matching record in the defect table with description = annotationId)
  // - Otherwise, use defects table (for general turbine view)
  const { data: confirmedDefectRecords = [] } = useDefects(filterInspectionId ?? '');
  // Fallback: fetch ALL defects for this turbine (works with both blade_id and turbine_id paths)
  const { data: turbineLevelDefects = [] } = useTurbineDefects(turbineId);
  const confirmedAnnotationIds = useMemo<Set<string>>(() => {
    const ids = new Set<string>();
    for (const d of confirmedDefectRecords) {
      if (d.description) ids.add(d.description);
    }
    // Also include annotations flagged as is_defect
    for (const a of dbAnnotations) {
      if (a.isDefect) ids.add(a.id);
    }
    return ids;
  }, [confirmedDefectRecords, dbAnnotations]);

  const defects: TurbineDefect[] = useMemo(() => {
    // Don't render defects until the full data pipeline is resolved.
    if (turbineInspIdsLoading || annotationsLoading || photoMapsLoading) return [];

    // Path 1: If we have annotations (from annotation table), use them
    if (annotationDefects.length > 0) {
      // Filter by confirmed defects if available
      if (confirmedAnnotationIds.size > 0) {
        return annotationDefects.filter(d => confirmedAnnotationIds.has(d.id));
      }
      return annotationDefects;
    }

    // Path 2: Use confirmed defect records for this specific inspection
    if (confirmedDefectRecords.length > 0) {
      const counters: Record<string, number> = {};
      return confirmedDefectRecords.map((d) => {
        const bladeLetter = 'A';
        counters[bladeLetter] = (counters[bladeLetter] || 0) + 1;
        const displayId = `${bladeLetter}${counters[bladeLetter]}`;
        return {
          id: d.id,
          displayId,
          type: d.type?.toUpperCase().replace(/_/g, ' ') ?? 'UNKNOWN',
          cat: d.severity ?? 3,
          blade: bladeLetter,
          side: d.side ?? 'LE',
          root: d.distance_from_root ?? 0,
          size: `${d.width_cm ?? 0} x ${d.height_cm ?? 0}`,
          description: d.description ?? '',
          resolved: d.resolved ?? false,
          images: [],
          notes: d.description ?? '',
          rootCause: d.root_cause ?? null,
          nextStep: d.next_step ?? null,
          comments: [],
        };
      });
    }

    // Path 3: Use turbine-level defects (listDefectsByTurbine — supports both blade_id and turbine_id paths)
    if (turbineLevelDefects.length > 0) {
      const counters: Record<string, number> = {};
      return turbineLevelDefects.map((d) => {
        const blade = d.bladePosition || 'A';
        counters[blade] = (counters[blade] || 0) + 1;
        const displayId = `${blade}${counters[blade]}`;
        return {
          id: d.id,
          displayId,
          type: d.type,
          cat: d.category,
          blade,
          side: d.side || 'LE',
          root: d.rootDistance || 0,
          size: `${d.defectWidth || 0} x ${d.defectHeight || 0}`,
          description: d.notes || '',
          resolved: d.resolved,
          images: [],
          notes: d.notes || '',
          rootCause: d.rootCause || null,
          nextStep: d.nextStep || null,
          comments: [],
        };
      });
    }

    // Path 4: inspectionData defects (from useTurbineInspection)
    if (inspectionData?.defects && inspectionData.defects.length > 0) {
      return inspectionData.defects;
    }

    return [];
  }, [annotationDefects, confirmedAnnotationIds, confirmedDefectRecords, turbineLevelDefects, inspectionData, annotationsLoading, photoMapsLoading, turbineInspIdsLoading]);
  const windFarmName = inspectionData?.windFarmName ?? '';
  const turbineName = inspectionData?.turbineName ?? '';
  const inspectionDate = inspectionData?.inspectionDate
    ? new Date(inspectionData.inspectionDate).toLocaleDateString('en-US')
    : '';
  const bladeLength = inspectionData?.bladeLength ?? 43;
  const bladeSerials: Record<string, string> = useMemo(() => {
    if (inspectionData?.blades) {
      const map: Record<string, string> = {};
      for (const b of inspectionData.blades) {
        map[b.position] = b.serialNumber;
      }
      return map;
    }
    return { A: '—', B: '—', C: '—' };
  }, [inspectionData]);

  // Initialize resolved map when defects change
  useEffect(() => {
    const map: Record<string, boolean> = {};
    defects.forEach((d) => { map[d.displayId] = d.resolved ?? false; });
    setResolvedMap(map);
  }, [defects]);

  // Computed stats from real data
  const catCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    defects.forEach((d) => {
      const cat = Number(d.cat) || 0;
      if (cat >= 1 && cat <= 5) counts[cat] = (counts[cat] ?? 0) + 1;
    });
    return counts;
  }, [defects]);

  const typeBreakdown = useMemo(() => {
    const map: Record<string, { total: number; cats: Record<number, number> }> = {};
    defects.forEach((d) => {
      if (!map[d.type]) map[d.type] = { total: 0, cats: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
      map[d.type]!.total++;
      map[d.type]!.cats[d.cat] = (map[d.type]!.cats[d.cat] ?? 0) + 1;
    });
    return Object.entries(map)
      .map(([type, data]) => ({
        type,
        short: type.length > 14 ? type.substring(0, 12) + '...' : type,
        total: data.total,
        cat5: data.cats[5] ?? 0,
        cat4: data.cats[4] ?? 0,
        cat3: data.cats[3] ?? 0,
        cat2: data.cats[2] ?? 0,
        cat1: data.cats[1] ?? 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [defects]);

  const donutData = useMemo(() => {
    const bladeLetters = ['A', 'B', 'C'];
    return bladeLetters.map((bl) => {
      const bladeDefects = defects.filter((d) => d.blade === bl);
      const series = [1, 2, 3, 4, 5].map((cat) => bladeDefects.filter((d) => Number(d.cat) === cat).length);
      return { label: `Blade ${bl}`, series };
    });
  }, [defects]);

  // Filtered defects for Details tab
  const filteredDefects = useMemo(() => {
    return defects.filter((d) => {
      if (filterType && d.type !== filterType) return false;
      if (filterCategory && d.cat !== Number(filterCategory)) return false;
      if (filterBlade && d.blade !== filterBlade) return false;
      if (filterSide && d.side !== filterSide) return false;
      return true;
    });
  }, [defects, filterType, filterCategory, filterBlade, filterSide]);

  const handleDefectClick = (defectId: string) => {
    setSelectedDefectId(defectId);
    setTab('details');
  };

  const handleResolvedToggle = (defectId: string) => {
    setResolvedMap((prev) => ({ ...prev, [defectId]: !prev[defectId] }));
  };

  const resolvedCount = Object.values(resolvedMap).filter(Boolean).length;

  // Unique values for filters
  const uniqueTypes = useMemo(() => [...new Set(defects.map((d) => d.type))], [defects]);
  const uniqueBlades = useMemo(() => [...new Set(defects.map((d) => d.blade))].sort(), [defects]);
  const uniqueSides = useMemo(() => [...new Set(defects.map((d) => d.side))].sort(), [defects]);

  // Map defectId (from URL) to displayId when defects load
  const urlDefectId = searchParams.get('defectId');
  const urlTab = searchParams.get('tab');
  useEffect(() => {
    if (defects.length === 0) return;
    if (urlDefectId) {
      const match = defects.find((d) => d.id === urlDefectId);
      if (match && selectedDefectId !== match.displayId) {
        setSelectedDefectId(match.displayId);
        setTab('details');
      }
    } else if (urlTab === 'details') {
      setSelectedDefectId(defects[0]!.displayId);
    }
  }, [defects, urlDefectId, urlTab]);

  // Scroll to selected defect row when switching to details
  useEffect(() => {
    if (tab === 'details' && selectedDefectId) {
      setTimeout(() => {
        const el = document.getElementById(`defect-row-${selectedDefectId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [tab, selectedDefectId]);

  // Map defects for BladesDiagram (needs id as the display id)
  const diagramDefects = useMemo(() => defects.map((d) => ({
    id: d.displayId,
    type: d.type,
    cat: d.cat,
    blade: d.blade,
    side: d.side,
    root: d.root,
  })), [defects]);

  if (isLoading) {
    return <div style={page}><div style={{ padding: 40, textAlign: 'center', color: C.muted }}>{t('turbineDetail.loadingData')}</div></div>;
  }

  if (!inspectionData) {
    return (
      <div style={page}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 16, padding: 48 }}>
          <Info size={48} color="#ccc" />
          <h3 style={{ fontSize: 18, fontWeight: 600, color: '#555', margin: 0 }}>{t('turbineDetail.noInspections')}</h3>
          <p style={{ fontSize: 14, color: '#888', margin: 0, textAlign: 'center', maxWidth: 400 }}>
            {t('turbineDetail.noInspectionsDesc')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={page}>
      {/* Toolbar: breadcrumb + phases + actions (hidden in shared/embedded view) */}
      {!isSharedView && !embedded && (
        <div style={toolbarRow}>
          <div style={{ ...toolbarLeftSt, display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              aria-label={t('general.back')}
              onClick={() => navigate(-1)}
              style={{ width: 32, height: 32, border: '1px solid #E5E7EB', borderRadius: 6, background: 'var(--color-neutral-0)', cursor: 'pointer', color: '#555', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flexShrink: 0 }}
            >
              <ArrowLeft size={16} />
            </button>
            <div style={breadcrumbSt}>
              <Link to={`/assets-wind/${windFarmId}`} style={bcLinkSt}>{windFarmName}</Link>
              <span style={bcSepSt}>&gt;</span>
              <a onClick={() => { if (windFarmId && turbineId) navigate(`/assets-wind/${windFarmId}/subasset/${turbineId}`); }} style={bcLinkSt}>{turbineName}</a>
              <span style={bcSepSt}>&gt;</span>
              <span style={{ ...bcLinkSt, cursor: 'default' }}>{inspectionDate}</span>
            </div>
          </div>
          <div style={toolbarCenterSt}>
            {[
              { num: 1, label: t('turbineDetail.phase1') },
              { num: 2, label: t('turbineDetail.phase2') },
              { num: 3, label: t('turbineDetail.phase3') },
              { num: 4, label: t('turbineDetail.phase4') },
            ].map((step) => (
              <button
                key={step.num}
                type="button"
                style={step.num === 4 ? phaseBtnActive : phaseBtnNormal}
                onClick={() => {
                  if (step.num === 4) return; // Already on results
                  const targetInspId = filterInspectionId || inspectionData?.inspectionId;
                  if (targetInspId) {
                    navigate(`/inspections/${targetInspId}/workflow?step=${step.num}`);
                  }
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, ...(step.num === 4 ? phaseLabelActive : phaseLabelNormal) }}>
                  {step.num < 4 && <Check size={14} strokeWidth={2.5} />}
                  {step.label}
                </span>
              </button>
            ))}
          </div>
          <div style={toolbarRightSt} />
        </div>
      )}

      {/* Top bar */}
      <div style={topBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ color: C.blue, fontSize: 20, fontWeight: 700, margin: 0 }}>{t('turbineDetail.blades')}</h2>
          <span style={infoDot}><Info size={16} color="#fff" /></span>
        </div>
        <div style={tabRow}>
          <button style={{ ...tabBtn, ...(tab === 'statistics' ? tabActive : {}) }} onClick={() => setTab('statistics')}>
            <BarChart3 size={15} /> {t('turbineDetail.statistics')}
          </button>
          <button style={{ ...tabBtn, ...(tab === 'details' ? tabActive : {}) }} onClick={() => setTab('details')}>
            <ListFilter size={15} /> {t('turbineDetail.details')}
          </button>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 6, border: '1.5px solid #5A8F5A', background: 'transparent', color: '#5A8F5A', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            onClick={(e) => setExportAnchorEl(e.currentTarget)}
          >
            <FileDown size={14} />
            {t('button.export')}
          </button>
          {!isSharedView && (
            <button
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 6, border: 'none', background: '#5A8F5A', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
              onClick={(e) => setShareAnchor(e.currentTarget)}
            >
              <Share2 size={14} />
              {t('button.share')}
            </button>
          )}
        </div>
      </div>

      <SharePopover
        anchorEl={shareAnchor}
        open={Boolean(shareAnchor)}
        onClose={() => setShareAnchor(null)}
        shareKey={`turbine-${turbineId}`}
        windFarmId={windFarmId}
        turbineId={turbineId}
      />

      <ExportPanel
        inspectionId={filterInspectionId || inspectionData?.inspectionId || ''}
        defects={defects.map((d): ResultsDefect => ({
          id: d.id,
          displayId: d.displayId,
          type: d.type,
          severity: d.cat,
          blade: d.blade,
          side: d.side,
          distanceFromRoot: d.root,
          widthCm: d.size ? parseFloat(d.size.split(' x ')[0] ?? '0') : null,
          heightCm: d.size ? parseFloat(d.size.split(' x ')[1] ?? '0') : null,
          description: d.description,
          resolved: resolvedMap[d.displayId] ?? d.resolved ?? false,
          images: d.images,
          notes: d.notes,
          rootCause: d.rootCause,
          nextStep: d.nextStep,
        }))}
        turbineName={turbineName}
        windFarmName={windFarmName}
        anchorEl={exportAnchorEl}
        open={exportOpen}
        onClose={() => setExportAnchorEl(null)}
        existingReport={null}
        blades={inspectionData?.blades}
        bladeLength={inspectionData?.bladeLength}
        inspectionDate={inspectionData?.inspectionDate}
        windFarmCoords={inspectionData?.windFarmCoords}
        windFarmId={windFarmId}
        turbineId={turbineId}
        campaignId={filterCampaignId ?? undefined}
      />

      <div style={body}>
        {/* ── Column 1: Blades + stats (matching Skyvisor layout) ── */}
        <div style={col1}>
          <BladesDiagram
            defects={diagramDefects}
            bladeSerials={bladeSerials}
            bladeLength={bladeLength}
            selectedDefectId={selectedDefectId}
            onDefectClick={handleDefectClick}
          />
          {/* Counters row: defects | resolved */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div style={counterCard}>
              <Info size={18} color={C.blue} />
              <p style={counterCardText}><strong>{defects.length}</strong> {t('turbineDetail.defects')}</p>
            </div>
            <div style={counterCard}>
              <CheckCircle size={18} color={C.cat1} />
              <p style={counterCardText}><strong>{resolvedCount}</strong> {t('turbineDetail.resolved')}</p>
            </div>
          </div>
          {/* Conclusion section */}
          <div style={conclusionCard}>
            <h5 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px', color: C.text }}><strong>{t('turbineDetail.conclusion')}</strong></h5>
            <div style={{ overflowY: 'auto', maxHeight: 70 }}>
              <p style={conclText}><b>Turbine ({turbineName}):</b><br /><i>{t('turbineDetail.noConclusion')}</i></p>
              {Object.entries(bladeSerials).map(([pos, serial]) => (
                <p key={pos} style={conclText}><b>Blade {pos} ({serial}):</b><br /><i>No conclusion for this blade.</i></p>
              ))}
            </div>
          </div>
          {/* Plan next inspection */}
          <button style={planBtn} onClick={() => navigate(`/inspections/new?windFarm=${windFarmId || inspectionData?.windFarmId || ''}`)}>
            {t('button.planNextInspection')}
          </button>
          {/* Request quote — only outside the shared/public view */}
          {!isSharedView && role === 'client' && (
            <button
              style={requestQuoteBtn}
              onClick={() =>
                navigate(
                  `/quotes/new?turbine=${turbineId ?? ''}&windFarm=${windFarmId || inspectionData?.windFarmId || ''}`,
                )
              }
            >
              {t('button.requestQuote')}
            </button>
          )}
        </div>

        {tab === 'statistics' ? (
          <>
            {/* ── Column 2: Breakdown by blade ── */}
            <div style={col2}>
              <h3 style={cardTitle}>{t('turbineDetail.breakdownByBlade')}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-around', alignItems: 'center' }}>
                {donutData.map((d) => (
                  <Donut key={d.label} label={d.label} series={d.series} />
                ))}
              </div>
            </div>

            {/* ── Column 3: Category + Type + Table ── */}
            <div style={col3}>
              <div style={card}>
                <h3 style={cardTitle}>{t('turbineDetail.breakdownByCategory')}</h3>
                <div style={catRow}>
                  {[
                    { n: 5, v: catCounts[5], c: C.cat5 },
                    { n: 4, v: catCounts[4], c: C.cat4 },
                    { n: 3, v: catCounts[3], c: C.cat3 },
                    { n: 2, v: catCounts[2], c: C.cat2 },
                    { n: 1, v: catCounts[1], c: C.cat1 },
                  ].map((c) => (
                    <div key={c.n} style={catCell}>
                      <span style={{ fontSize: 26, fontWeight: 700, color: C.text }}>{c.v}</span>
                      <div style={{ height: 3, width: '100%', background: c.c, borderRadius: 2, margin: '6px 0' }} />
                      <span style={{ fontSize: 13, color: C.muted, fontWeight: 600 }}>{`${t('turbineDetail.cat')} ${c.n}`}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ ...card, flex: 1, display: 'flex', flexDirection: 'column' }}>
                <h3 style={cardTitle}>{t('turbineDetail.breakdownByType')}</h3>
                <div style={{ flex: 1, minHeight: 200 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={typeBreakdown} margin={{ top: 10, right: 10, left: -20, bottom: 30 }}>
                      <CartesianGrid vertical={false} stroke={C.border} />
                      <XAxis dataKey="short" tick={{ fontSize: 9, fill: C.muted }} interval={0} angle={0} />
                      <YAxis tick={{ fontSize: 10, fill: C.muted }} />
                      <RTooltip
                        formatter={(val: number, name: string) => {
                          const catNum = name.replace('cat', '');
                          return [val, `${t('turbineDetail.cat')} ${catNum}`];
                        }}
                        contentStyle={{ fontSize: 11, borderRadius: 6 }}
                      />
                      <Bar dataKey="cat1" stackId="a" fill={C.cat1} />
                      <Bar dataKey="cat2" stackId="a" fill={C.cat2} />
                      <Bar dataKey="cat3" stackId="a" fill={C.cat3} />
                      <Bar dataKey="cat4" stackId="a" fill={C.cat4} />
                      <Bar dataKey="cat5" stackId="a" fill={C.cat5} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div style={card}>
                <h3 style={cardTitle}>{t('turbineDetail.defectOverview')}</h3>
                <OverviewTable typeBreakdown={typeBreakdown} catCounts={catCounts} totalDefects={defects.length} />
              </div>
            </div>
          </>
        ) : (
          /* ── Details tab ── */
          <div style={{ display: 'flex', flex: 1, gap: 16, minWidth: 0 }}>
            <div style={{ flex: '1 1 60%', minWidth: 0 }}>
              <div style={card}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <h3 style={cardTitle}>{t('turbineDetail.defectsDetail')}</h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select style={filterSelect} value={filterType} onChange={(e) => setFilterType(e.target.value)} aria-label="Filter by type">
                      <option value="">{t('turbineDetail.filterType')}</option>
                      {uniqueTypes.map((t2) => <option key={t2} value={t2}>{t2}</option>)}
                    </select>
                    <select style={filterSelect} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} aria-label="Filter by category">
                      <option value="">{t('turbineDetail.filterCategory')}</option>
                      {[5, 4, 3, 2, 1].map((c) => <option key={c} value={c}>{`${t('turbineDetail.cat')} ${c}`}</option>)}
                    </select>
                    <select style={filterSelect} value={filterBlade} onChange={(e) => setFilterBlade(e.target.value)} aria-label="Filter by blade">
                      <option value="">{t('turbineDetail.filterBlade')}</option>
                      {uniqueBlades.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <select style={filterSelect} value={filterSide} onChange={(e) => setFilterSide(e.target.value)} aria-label="Filter by side">
                      <option value="">{t('turbineDetail.filterSide')}</option>
                      {uniqueSides.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <DetailsTable defects={filteredDefects} selectedId={selectedDefectId} onSelect={setSelectedDefectId} onEdit={(id) => {
                  const defect = defects.find(d => d.id === id);
                  // In Path 1 (annotation defects), d.id IS the annotation ID.
                  // In Path 2/3, d.description stores the annotation ID.
                  const annotationId = defect?.description || defect?.id || id;
                  navigate(`/inspections/${inspectionData?.inspectionId ?? id}/workflow?step=3&defectId=${annotationId}`);
                }} resolvedMap={resolvedMap} onResolvedToggle={handleResolvedToggle} readonly={isSharedView || role === 'supervisor'} />
              </div>
            </div>
            {selectedDefectId && (
              <div style={{ flex: '0 0 38%', minWidth: 0 }}>
                <DefectDetailPanel defect={defects.find((d) => d.displayId === selectedDefectId) ?? null} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
