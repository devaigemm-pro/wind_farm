import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/components/design-system';
import { useCreateAnnotation, useUpdateAnnotation, useDeleteAnnotation, useCampaignInspectionIds, useMultiAnnotations } from '@/hooks/useAnnotations';
import { useInspectionPhotos, getPhotoPublicUrl, getFaceShort } from '@/hooks/useInspectionPhotos';
import { useUpdateVerticalBlade } from '@/hooks/useInspectionMutations';
import { useTogglePhotoTag, useMarkPhotoViewed } from '@/hooks/usePhotoTags';
import { useRotatePhoto } from '@/hooks/useRotatePhoto';
import { useAnnotationTypes } from '@/hooks/useAnnotationTypes';
import { supabase } from '@/lib/supabase';
import type { Inspection } from '@/types';

export interface AnnotateStepProps {
  inspectionId: string;
  inspection?: Inspection;
  campaignId?: string | null;
  savedThumbId?: string | null;
  savedBlade?: string | null;
  onSelectionChange?: (thumbId: string, blade: string) => void;
}

// ─── Thumbnail data derived from inspection_photo ────────────────────────────
export interface ThumbnailData {
  id: string;       // inspection_photo.id
  src: string;      // thumbnail URL (small, fast loading)
  viewerSrc: string; // viewer URL (high quality for main display)
  blade: string;    // A, B, C (from blade position)
  face: string;     // SS, PS, LE, TE (short label)
  hasAnnotation: boolean; // derived from annotations
  isTagged: boolean;     // false by default (feature pending)
  bladeRootDistance: number | null; // distance from blade root in meters
  distanceToBlade: number | null;   // distance from drone to blade in meters
  rotation: number; // rotation angle in degrees (0, 90, 180, 270)
}

// ─── Face short → DB value mapping ───────────────────────────────────────────
export const FACE_SHORT_TO_DB: Record<string, string> = {
  LE: 'leading_edge',
  TE: 'trailing_edge',
  SS: 'suction_side',
  PS: 'pressure_side',
};

// ─── Colors ──────────────────────────────────────────────────────────────────

export function useAnnotateStep({ inspectionId, inspection, campaignId: propCampaignId, savedThumbId, savedBlade, onSelectionChange }: AnnotateStepProps) {
  const { role } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  // ─── Fetch ALL inspections of the campaign ─────────────────────────────────
  const campaignId = propCampaignId ?? inspection?.campaign_id ?? null;
  const { data: campaignInspIds = [] } = useCampaignInspectionIds(campaignId);

  // ─── Load annotations from ALL inspections in the campaign ─────────────────
  const { data: dbAnnotations = [], isLoading: annotationsLoading } = useMultiAnnotations(
    campaignInspIds.length > 0 ? campaignInspIds : (inspectionId ? [inspectionId] : [])
  );
  const createAnnotation = useCreateAnnotation();
  const updateAnnotation = useUpdateAnnotation(inspectionId);
  const deleteAnnotation = useDeleteAnnotation(inspectionId);
  const { data: annotationTypes = [] } = useAnnotationTypes();
  const [saveError, setSaveError] = useState<string | null>(null);

  // ─── Fetch photos from inspection_photo table (ALL blades of the campaign) ─
  const { data: photos = [], isLoading: photosLoading } = useInspectionPhotos(campaignId, null);

  // ─── Build bladeId → position letter mapping ──────────────────────────────
  // Use the real blade position from the DB (1=A, 2=B, 3=C)
  const bladePositionMap = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const posLetters: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };
    for (const photo of photos) {
      if (!map[photo.bladeId]) {
        map[photo.bladeId] = posLetters[photo.bladePosition] ?? String(photo.bladePosition);
      }
    }
    return map;
  }, [photos]);

  // Reverse map: position letter → bladeId (for updating photo blade assignment)
  const letterToBladeId = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const [bladeId, letter] of Object.entries(bladePositionMap)) {
      if (!map[letter]) map[letter] = bladeId;
    }
    return map;
  }, [bladePositionMap]);

  // ─── Blade serial numbers from photo data ───────────────────────────────────
  const bladeSerials: Record<string, string> = useMemo(() => {
    const map: Record<string, string> = {};
    const posL: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };
    for (const photo of photos) {
      const posLetter = posL[photo.bladePosition] ?? String(photo.bladePosition);
      if (photo.bladeSerialNumber && !map[posLetter]) {
        map[posLetter] = photo.bladeSerialNumber;
      }
    }
    return map;
  }, [photos]);

  // ─── Tagged photos from BD (metadata.tagged field) ──────────────────────────
  const toggleTag = useTogglePhotoTag();
  const markViewed = useMarkPhotoViewed();
  const rotatePhoto = useRotatePhoto();
  const taggedPhotos = useMemo(() => {
    return new Set(photos.filter(p => p.isTagged).map(p => p.id));
  }, [photos]);

  // ─── Derive thumbnails from real photo data ────────────────────────────────
  const thumbnails = useMemo<ThumbnailData[]>(() => {
    if (!photos || photos.length === 0) return [];
    const annotatedPhotoIds = new Set(dbAnnotations.map((a) => a.thumbnailId));
    return photos.map((photo) => ({
      id: photo.id,
      // Use pre-generated thumbnail URL if available, fallback to transform
      src: photo.thumbnailUrl || getPhotoPublicUrl(photo.storagePath, 'thumbnail'),
      viewerSrc: getPhotoPublicUrl(photo.storagePath, 'viewer'),
      blade: bladePositionMap[photo.bladeId] ?? 'A',
      face: getFaceShort(photo.face),
      hasAnnotation: annotatedPhotoIds.has(photo.id),
      isTagged: taggedPhotos.has(photo.id),
      bladeRootDistance: photo.bladeRootDistance,
      distanceToBlade: photo.distanceToBlade,
      rotation: photo.rotation,
    }));
  }, [photos, dbAnnotations, bladePositionMap, taggedPhotos]);

  // ─── Helper: compute root distance from photo metadata + annotation Y ───
  function computeRootDistance(thumbnailId: string, yPercent: number): number {
    const thumb = thumbnails.find(t => t.id === thumbnailId);
    if (thumb && thumb.bladeRootDistance != null) {
      const dtb = thumb.distanceToBlade || 5;
      const vertCoverage = 2 * dtb * Math.tan((56.7 * Math.PI / 180) / 2) / 6;
      const offset = (yPercent / 100) * vertCoverage;
      return Math.round((thumb.bladeRootDistance + offset) * 10) / 10;
    }
    return Math.round(yPercent * 0.43 * 10) / 10;
  }

  // Group DB annotations by thumbnail_id for rendering
  const savedAnnotations = useMemo(() => {
    const grouped: Record<string, { id: string; x: number; y: number; w: number; h: number; angle: number; type: string; category: number; note: string }[]> = {};
    for (const ann of dbAnnotations) {
      if (!grouped[ann.thumbnailId]) grouped[ann.thumbnailId] = [];
      grouped[ann.thumbnailId]!.push({
        id: ann.id,
        x: ann.x,
        y: ann.y,
        w: ann.w,
        h: ann.h,
        angle: ann.angle,
        type: ann.type,
        category: ann.category,
        note: ann.note,
      });
    }
    return grouped;
  }, [dbAnnotations]);

  const [fastForward, setFastForward] = useState(false);
  const [selectedBlades, setSelectedBlades] = useState<Set<string>>(new Set(['A', 'B', 'C']));
  const [selectedFaces, setSelectedFaces] = useState<Set<string>>(new Set(['SS', 'PS', 'LE', 'TE']));
  const [selectedThumbnail, setSelectedThumbnail] = useState<string>(savedThumbId || '');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [selectedDefectBlade, setSelectedDefectBlade] = useState<string>(savedBlade || 'A');
  
  // Right panel state — empty until a defect is selected
  // Right panel state
  const [changeBladeExpanded, setChangeBladeExpanded] = useState(false);
  const [comparisonExpanded, setComparisonExpanded] = useState(true);
  const [turbineInfoExpanded, setTurbineInfoExpanded] = useState(true);
  const [showBladeConfirm, setShowBladeConfirm] = useState(false);
  const storageKey = `vertical-blade-${inspectionId}`;
  const [verticalBlade, setVerticalBlade] = useState<string>(() => {
    const dbVal = (inspection as { vertical_blade?: string | null } | undefined)?.vertical_blade;
    if (dbVal && ['A','B','C'].includes(dbVal)) return dbVal;
    return localStorage.getItem(storageKey) || 'A';
  });
  const [pendingVerticalBlade, setPendingVerticalBlade] = useState<string>(() => {
    const dbVal = (inspection as { vertical_blade?: string | null } | undefined)?.vertical_blade;
    if (dbVal && ['A','B','C'].includes(dbVal)) return dbVal;
    return localStorage.getItem(storageKey) || 'A';
  });
  const updateVerticalBladeMutation = useUpdateVerticalBlade(inspectionId);

  // Sync verticalBlade from inspection data or localStorage when it loads
  useEffect(() => {
    const dbBlade = (inspection as { vertical_blade?: string | null } | undefined)?.vertical_blade;
    if (dbBlade && ['A','B','C'].includes(dbBlade)) {
      setVerticalBlade(dbBlade);
      setPendingVerticalBlade(dbBlade);
    } else {
      const stored = localStorage.getItem(storageKey);
      if (stored && ['A','B','C'].includes(stored)) {
        setVerticalBlade(stored);
        setPendingVerticalBlade(stored);
      }
    }
  }, [inspection, storageKey]);

  const [showEditPopover, setShowEditPopover] = useState(false);
  const [showAnnotationPopover, setShowAnnotationPopover] = useState(false);
  const [annotationType, setAnnotationType] = useState('LE EROSION');
  const [annotationCategory, setAnnotationCategory] = useState(2);
  const [annotationNote, setAnnotationNote] = useState('');
  const [annotationSuggestionsOpen, setAnnotationSuggestionsOpen] = useState(false);
  // Derive thumbnail annotation counts from DB data
  const thumbnailAnnotations = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [thumbId, anns] of Object.entries(savedAnnotations)) {
      counts[thumbId] = anns.length;
    }
    return counts;
  }, [savedAnnotations]);
  const [drawingPoints, setDrawingPoints] = useState<{ x: number; y: number }[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawEnd, setDrawEnd] = useState<{ x: number; y: number } | null>(null);
  const [drawConfirmed, setDrawConfirmed] = useState(false);
  // drawPhase: 'idle' → 'drawing-line' (mousedown+drag) → 'expanding' (after mouseup, move to set width) → 'idle' (click confirms)
  const [drawPhase, setDrawPhase] = useState<'idle' | 'drawing-line' | 'expanding'>('idle');
  const [drawWidth, setDrawWidth] = useState(3); // perpendicular width in % units
  const [drawShape, setDrawShape] = useState<'rect' | 'oval' | 'pencil'>('rect');
  const isMouseDownRef = useRef(false);
  // Pencil polygon: index of the vertex currently being dragged (-1 = none)
  const draggingVertexRef = useRef<number>(-1);
  const viewerImgRef = useRef<HTMLImageElement | null>(null);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);

  // ─── Image transition: show thumbnail as placeholder while full-res loads ──
  const [viewerLoaded, setViewerLoaded] = useState(false);
  const prevThumbRef = useRef<string>('');

  // Compute the image content rect (accounting for objectFit:contain letterboxing).
  // This is a pure computation — no state dependency — so it always returns fresh values.
  const computeImageRect = useCallback(() => {
    const img = viewerImgRef.current;
    const container = viewerContainerRef.current;
    if (!img || !container || !img.naturalWidth || !img.naturalHeight) {
      const cw = container?.clientWidth || 1;
      const ch = container?.clientHeight || 1;
      return { offsetX: 0, offsetY: 0, width: cw, height: ch };
    }
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const containerAR = cw / ch;
    const imageAR = img.naturalWidth / img.naturalHeight;
    let imgWidth: number, imgHeight: number, offsetX: number, offsetY: number;
    if (imageAR > containerAR) {
      imgWidth = cw; imgHeight = cw / imageAR; offsetX = 0; offsetY = (ch - imgHeight) / 2;
    } else {
      imgHeight = ch; imgWidth = ch * imageAR; offsetX = (cw - imgWidth) / 2; offsetY = 0;
    }
    return { offsetX, offsetY, width: imgWidth, height: imgHeight };
  }, []);

  // State to force re-render when container resizes (so annotation layer repositions)
  const [, setLayoutTick] = useState(0);

  const getImageRect = useCallback((_containerRect: DOMRect) => {
    return computeImageRect();
  }, [computeImageRect]);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [editBlade, setEditBlade] = useState('B');
  const [editSide, setEditSide] = useState('LE');
  const [editRootDistance, setEditRootDistance] = useState(0);
  const [editDistanceToBlade, setEditDistanceToBlade] = useState(4.2);
  const [metaBlade, setMetaBlade] = useState('A');
  const [metaSide, setMetaSide] = useState('LE');
  const [metaRootDist, setMetaRootDist] = useState(0);
  const [metaDistBlade, setMetaDistBlade] = useState(0);

  // Recalculate annotation layer position on container resize
  const recalcImgContentStyle = useCallback(() => {
    setLayoutTick(t => t + 1);
  }, []);

  // ─── Image zoom & pan ───────────────────────────────────────────────────────
  const [zoomLevel, setZoomLevel] = useState(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const handleZoomIn = useCallback(() => {
    setZoomLevel(prev => Math.min(prev + 0.5, 6.0));
  }, []);
  const handleZoomOut = useCallback(() => {
    setZoomLevel(prev => {
      const next = Math.max(prev - 0.5, 1.0);
      if (next === 1.0) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  }, []);
  const handleZoomReset = useCallback(() => {
    setZoomLevel(1.0);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  // ─── Image adjustment controls (Contrast, Brightness, Saturation) ──────────
  const [imgContrast, setImgContrast] = useState(1);
  const [imgBrightness, setImgBrightness] = useState(1);
  const [imgSaturation, setImgSaturation] = useState(1);
  const [showImageAdjust, setShowImageAdjust] = useState(false);
  const [showBladeOverlay, setShowBladeOverlay] = useState(false);

  // Reset loaded state when thumbnail changes
  useEffect(() => {
    if (selectedThumbnail && selectedThumbnail !== prevThumbRef.current) {
      setViewerLoaded(false);
      setZoomLevel(1.0);
      setPanOffset({ x: 0, y: 0 });
      prevThumbRef.current = selectedThumbnail;
    }
  }, [selectedThumbnail]);

  // Keep imgContentStyle in sync with container size (resize, layout shift)
  useEffect(() => {
    const container = viewerContainerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      recalcImgContentStyle();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [recalcImgContentStyle]);

  // Preload adjacent images for instant transitions
  const preloadCache = useRef<Set<string>>(new Set());
  const preloadImage = useCallback((src: string) => {
    if (!src || preloadCache.current.has(src)) return;
    preloadCache.current.add(src);
    const img = new Image();
    img.src = src;
  }, []);

  const filteredThumbnails = useMemo(() => {
    return thumbnails.filter(t => {
      // Blade filter: if no blades selected, show all; otherwise filter
      if (selectedBlades.size > 0 && !selectedBlades.has(t.blade)) return false;
      // Face filter: if no faces selected, show all; otherwise filter
      if (selectedFaces.size > 0 && !selectedFaces.has(t.face)) return false;
      if (categoryFilter === 'unseen') return !t.hasAnnotation && !t.isTagged && !((thumbnailAnnotations[t.id] ?? 0) > 0);
      if (categoryFilter === 'tagged') return t.isTagged;
      if (categoryFilter === 'annots') return t.hasAnnotation || ((thumbnailAnnotations[t.id] ?? 0) > 0);
      return true;
    });
  }, [selectedBlades, selectedFaces, categoryFilter, thumbnailAnnotations, thumbnails]);

  const groupedThumbnails = useMemo(() => {
    // Fixed order: A→B→C, faces LE→TE→PS→SS. Does NOT change with verticalBlade.
    const faceOrder = ['LE', 'TE', 'PS', 'SS'];
    const bladeOrder = ['A', 'B', 'C'];
    
    const groups: Record<string, ThumbnailData[]> = {};
    
    for (const blade of bladeOrder) {
      for (const face of faceOrder) {
        const serial = bladeSerials[blade];
        const label = serial ? `${blade} (${serial}) - ${face}` : `${blade} - ${face}`;
        const items = filteredThumbnails.filter(t => t.blade === blade && t.face === face);
        if (items.length > 0) {
          groups[label] = items;
        }
      }
    }
    
    return groups;
  }, [filteredThumbnails, bladeSerials]);

  // Auto-select: restore saved selection or pick first VISIBLE thumbnail (from grouped order)
  useEffect(() => {
    if (thumbnails.length > 0 && !selectedThumbnail) {
      const firstGroup = Object.values(groupedThumbnails)[0];
      const firstVisible = firstGroup?.[0];
      const target = firstVisible || thumbnails[0]!;
      setSelectedThumbnail(target.id);
      setSelectedDefectBlade(target.blade);
      // Populate metadata bar with distance data from BD (round decimals)
      if (target.bladeRootDistance != null) setMetaRootDist(Math.round(target.bladeRootDistance));
      if (target.distanceToBlade != null) setMetaDistBlade(Math.round(target.distanceToBlade * 10) / 10);
      onSelectionChange?.(target.id, target.blade);
      // Mark first photo as viewed so progress starts counting
      markViewed.mutate({ photoId: target.id, campaignId });
    }
  }, [thumbnails, groupedThumbnails]);

  // Navigation: find current index in filtered list for prev/next
  const flatFilteredThumbs = useMemo(() => {
    const flat: ThumbnailData[] = [];
    for (const thumbs of Object.values(groupedThumbnails)) {
      flat.push(...thumbs);
    }
    return flat;
  }, [groupedThumbnails]);

  const currentThumbIndex = flatFilteredThumbs.findIndex(t => t.id === selectedThumbnail);

  // Preload next/prev viewer images when current changes
  useEffect(() => {
    if (flatFilteredThumbs.length === 0 || currentThumbIndex < 0) return;
    const prevIdx = currentThumbIndex > 0 ? currentThumbIndex - 1 : flatFilteredThumbs.length - 1;
    const nextIdx = currentThumbIndex < flatFilteredThumbs.length - 1 ? currentThumbIndex + 1 : 0;
    preloadImage(flatFilteredThumbs[prevIdx]?.viewerSrc ?? '');
    preloadImage(flatFilteredThumbs[nextIdx]?.viewerSrc ?? '');
    // Also preload 2 ahead for fast scrolling
    const next2Idx = (currentThumbIndex + 2) % flatFilteredThumbs.length;
    preloadImage(flatFilteredThumbs[next2Idx]?.viewerSrc ?? '');
  }, [currentThumbIndex, flatFilteredThumbs, preloadImage]);

  // Escape key cancels in-progress drawing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawPhase !== 'idle' || drawStart || drawEnd || isDrawing) {
          setDrawPhase('idle');
          setDrawStart(null);
          setDrawEnd(null);
          setDrawConfirmed(false);
          setDrawWidth(3);
          setDrawingPoints([]);
          setIsDrawing(false);
          isMouseDownRef.current = false;
          draggingVertexRef.current = -1;
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawPhase, drawStart, drawEnd, isDrawing]);

  // Auto-scroll selected thumbnail into view in sidebar
  useEffect(() => {
    if (selectedThumbnail) {
      const el = document.getElementById(`thumb-${selectedThumbnail}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedThumbnail]);

  // ─── Turbine info derived from inspection ─────────────────────────────────
  const turbine = inspection?.blade?.turbine ?? inspection?.turbine;
  const turbineId = turbine?.id ?? inspection?.turbine_id ?? null;
  const turbineModel = turbine?.model ?? '—';
  const turbinePower = turbine?.power_kw ? `${turbine.power_kw} kW` : '—';
  const turbineCommissioning = turbine?.powering_date
    ? new Date(turbine.powering_date).toLocaleDateString()
    : '—';

  // ─── Comparison: other inspections of the same turbine ─────────────────────
  const { data: turbineInspections = [] } = useQuery({
    queryKey: ['turbine-inspections-comparison', turbineId],
    queryFn: async () => {
      if (!turbineId) return [];
      const { data, error } = await supabase
        .from('inspection')
        .select('id, scheduled_date, status, campaign_id')
        .or(`turbine_id.eq.${turbineId}`)
        .order('scheduled_date', { ascending: false })
        .limit(10);
      if (error || !data) return [];
      return data as { id: string; scheduled_date: string; status: string; campaign_id: string | null }[];
    },
    enabled: !!turbineId,
    staleTime: 5 * 60 * 1000,
  });

  // Loading state while checking photos and annotations (rendered by AnnotateStep).
  const isLoading = photosLoading || annotationsLoading;
  // Note: when no photos available, the component renders normally with empty thumbnail list.
  // This shows the full UI structure (sidebar, viewer, panels) ready for when photos arrive.

  const annotsCount = thumbnails.filter(t => t.hasAnnotation || ((thumbnailAnnotations[t.id] ?? 0) > 0)).length;

  // Compute image rect for annotation layer positioning (recalculates on every render)
  const imgRect = computeImageRect();
  const imgContentStyle = {
    top: `${imgRect.offsetY}px`,
    left: `${imgRect.offsetX}px`,
    width: `${imgRect.width}px`,
    height: `${imgRect.height}px`,
  };
  const taggedCount = thumbnails.filter(t => t.isTagged).length;
  const unseenCount = thumbnails.filter(t => !t.hasAnnotation && !t.isTagged && !((thumbnailAnnotations[t.id] ?? 0) > 0)).length;
  const viewedCount = photos.filter(p => p.isViewed).length;
  const reviewProgress = thumbnails.length > 0 ? Math.round((viewedCount / thumbnails.length) * 100) : 0;

  // Sync right panel when thumbnail changes
  const handleThumbnailSelect = (thumbId: string) => {
    setSelectedThumbnail(thumbId);
    // Mark photo as viewed in BD (only writes if not already viewed)
    markViewed.mutate({ photoId: thumbId, campaignId });
    const thumb = thumbnails.find(t => t.id === thumbId);
    if (thumb) {
      setSelectedDefectBlade(thumb.blade);
      // Update metadata bar with blade/side/distance info
      setMetaBlade(thumb.blade);
      setMetaSide(thumb.face);
      if (thumb.bladeRootDistance != null) setMetaRootDist(Math.round(thumb.bladeRootDistance));
      if (thumb.distanceToBlade != null) setMetaDistBlade(Math.round(thumb.distanceToBlade * 10) / 10);
      // Notify parent to persist selection across step changes
      onSelectionChange?.(thumbId, thumb.blade);
    }
  };

  const handlePrevPhoto = () => {
    if (flatFilteredThumbs.length === 0) return;
    if (fastForward) {
      // Jump back 3 photos (one row in the thumbnail grid)
      const prevIndex = (currentThumbIndex - 3 + flatFilteredThumbs.length) % flatFilteredThumbs.length;
      handleThumbnailSelect(flatFilteredThumbs[prevIndex]!.id);
    } else {
      const prevIndex = currentThumbIndex > 0 ? currentThumbIndex - 1 : flatFilteredThumbs.length - 1;
      handleThumbnailSelect(flatFilteredThumbs[prevIndex]!.id);
    }
  };

  const handleNextPhoto = () => {
    if (flatFilteredThumbs.length === 0) return;
    if (fastForward) {
      // Jump forward 3 photos (one row in the thumbnail grid)
      const nextIndex = (currentThumbIndex + 3) % flatFilteredThumbs.length;
      handleThumbnailSelect(flatFilteredThumbs[nextIndex]!.id);
    } else {
      const nextIndex = currentThumbIndex < flatFilteredThumbs.length - 1 ? currentThumbIndex + 1 : 0;
      handleThumbnailSelect(flatFilteredThumbs[nextIndex]!.id);
    }
  };

  const handleToggleFlag = () => {
    if (role === 'supervisor') return;
    if (!selectedThumbnail) return;
    const currentlyTagged = taggedPhotos.has(selectedThumbnail);
    toggleTag.mutate({ photoId: selectedThumbnail, isTagged: !currentlyTagged });
  };

  const currentThumb = thumbnails.find(t => t.id === selectedThumbnail);

  const selectedBladeLabel = `${pendingVerticalBlade} - ${bladeSerials[pendingVerticalBlade] || ''}`;

  const toggleBlade = (blade: string) => {
    setSelectedBlades(prev => {
      const next = new Set(prev);
      if (next.has(blade)) next.delete(blade);
      else next.add(blade);
      return next;
    });
  };

  const toggleFace = (face: string) => {
    setSelectedFaces(prev => {
      const next = new Set(prev);
      if (next.has(face)) next.delete(face);
      else next.add(face);
      return next;
    });
  };

  return {
    inspectionId, inspection, onSelectionChange, isLoading,
    role, t, queryClient, campaignId, campaignInspIds, dbAnnotations, annotationsLoading, createAnnotation,
    updateAnnotation, deleteAnnotation, annotationTypes, saveError, setSaveError, photos, photosLoading, bladePositionMap,
    letterToBladeId, bladeSerials, toggleTag, markViewed, rotatePhoto, taggedPhotos, thumbnails, computeRootDistance,
    savedAnnotations, fastForward, setFastForward, selectedBlades, setSelectedBlades, selectedFaces, setSelectedFaces, selectedThumbnail,
    setSelectedThumbnail, categoryFilter, setCategoryFilter, selectedDefectBlade, setSelectedDefectBlade, changeBladeExpanded, setChangeBladeExpanded, comparisonExpanded,
    setComparisonExpanded, turbineInfoExpanded, setTurbineInfoExpanded, showBladeConfirm, setShowBladeConfirm, storageKey, verticalBlade, setVerticalBlade,
    pendingVerticalBlade, setPendingVerticalBlade, updateVerticalBladeMutation, showEditPopover, setShowEditPopover, showAnnotationPopover, setShowAnnotationPopover, annotationType,
    setAnnotationType, annotationCategory, setAnnotationCategory, annotationNote, setAnnotationNote, annotationSuggestionsOpen, setAnnotationSuggestionsOpen, thumbnailAnnotations,
    drawingPoints, setDrawingPoints, isDrawing, setIsDrawing, drawStart, setDrawStart, drawEnd, setDrawEnd,
    drawConfirmed, setDrawConfirmed, drawPhase, setDrawPhase, drawWidth, setDrawWidth, drawShape, setDrawShape,
    isMouseDownRef, draggingVertexRef, viewerImgRef, viewerContainerRef, viewerLoaded, setViewerLoaded, prevThumbRef, computeImageRect,
    setLayoutTick, getImageRect, editingAnnotationId, setEditingAnnotationId, editBlade, setEditBlade, editSide, setEditSide,
    editRootDistance, setEditRootDistance, editDistanceToBlade, setEditDistanceToBlade, metaBlade, setMetaBlade, metaSide, setMetaSide,
    metaRootDist, setMetaRootDist, metaDistBlade, setMetaDistBlade, recalcImgContentStyle, zoomLevel, setZoomLevel, panOffset,
    setPanOffset, isPanning, setIsPanning, panStartRef, handleZoomIn, handleZoomOut, handleZoomReset, imgContrast,
    setImgContrast, imgBrightness, setImgBrightness, imgSaturation, setImgSaturation, showImageAdjust, setShowImageAdjust, showBladeOverlay,
    setShowBladeOverlay, preloadCache, preloadImage, filteredThumbnails, groupedThumbnails, flatFilteredThumbs, currentThumbIndex, turbine,
    turbineId, turbineModel, turbinePower, turbineCommissioning, turbineInspections, annotsCount, imgRect, imgContentStyle,
    taggedCount, unseenCount, viewedCount, reviewProgress, handleThumbnailSelect, handlePrevPhoto, handleNextPhoto, handleToggleFlag,
    currentThumb, selectedBladeLabel, toggleBlade, toggleFace,
  };
}

export type AnnotateVM = ReturnType<typeof useAnnotateStep>;
