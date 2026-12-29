import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Search,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  X,
  FileText,
  Wrench,
  Droplets,
  ShieldCheck,
  ShieldAlert,
  TrendingUp,
  History,
  FileSpreadsheet,
  Layers,
  type LucideIcon,
} from 'lucide-react';
import { Skeleton } from '@/components/atoms/Skeleton';
import { EmptyState } from '@/components/molecules';
import { useAuth } from '@/hooks/useAuth';
import { useAllReports } from '@/hooks/useReports';
import { useLanguage } from '@/components/design-system';
import { getPdfBlob, downloadBlob } from '@/utils/pdfStorage';
import { supabase } from '@/lib/supabase';
import { reportsService } from '@/services/reports.service';
import type { ReportKind, ReportListRow, ReportSortField } from '@/types';

type SortDir = 'asc' | 'desc';

/** Filter options, in display order. */
const KIND_ORDER: ReportKind[] = [
  'inspection',
  'repair',
  'cleaning',
  'hoist_certification',
  'hoist_not_certified',
  'campaign_progress',
  'repair_history',
  'repair_category_xlsx',
  'consolidated',
];

/** Visual identity of each report kind (chip + icon), muted palette. */
const KIND_STYLE: Record<ReportKind, { icon: LucideIcon; bg: string; fg: string }> = {
  inspection: { icon: FileText, bg: 'rgba(90, 143, 90, 0.10)', fg: '#3F6B3F' },
  repair: { icon: Wrench, bg: 'rgba(217, 119, 6, 0.10)', fg: '#92400E' },
  cleaning: { icon: Droplets, bg: 'rgba(14, 116, 144, 0.10)', fg: '#155E75' },
  hoist_certification: { icon: ShieldCheck, bg: 'rgba(30, 64, 175, 0.08)', fg: '#1E40AF' },
  hoist_not_certified: { icon: ShieldAlert, bg: 'rgba(185, 28, 28, 0.08)', fg: '#991B1B' },
  campaign_progress: { icon: TrendingUp, bg: 'rgba(91, 33, 182, 0.08)', fg: '#5B21B6' },
  repair_history: { icon: History, bg: 'rgba(100, 116, 139, 0.12)', fg: '#334155' },
  repair_category_xlsx: { icon: FileSpreadsheet, bg: 'rgba(21, 128, 61, 0.10)', fg: '#166534' },
  consolidated: { icon: Layers, bg: 'rgba(100, 116, 139, 0.12)', fg: '#334155' },
};

export function Reports() {
  const { role } = useAuth();
  const { data: rows, isLoading } = useAllReports();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  // State
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<ReportKind | 'all'>('all');
  const [sortField, setSortField] = useState<ReportSortField>('inspectionDate');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const kindLabel = (kind: ReportKind) => t(`reports.kind.${kind}`);

  // Only the kinds that actually have reports are offered in the filter.
  const availableKinds = useMemo(() => {
    const present = new Set((rows ?? []).map((r) => r.kind));
    return KIND_ORDER.filter((k) => present.has(k));
  }, [rows]);
  const kindCounts = useMemo(() => {
    const counts = new Map<ReportKind, number>();
    for (const r of rows ?? []) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
    return counts;
  }, [rows]);

  // Filter
  const filtered = useMemo(() => {
    if (!rows) return [];
    const byKind = kindFilter === 'all' ? rows : rows.filter((r) => r.kind === kindFilter);
    if (!search.trim()) return byKind;
    const q = search.toLowerCase();
    return byKind.filter(
      (r) =>
        r.asset.toLowerCase().includes(q) ||
        r.subAsset.toLowerCase().includes(q) ||
        kindLabel(r.kind).toLowerCase().includes(q) ||
        (r.note && r.note.toLowerCase().includes(q)) ||
        (r.filename && r.filename.toLowerCase().includes(q)) ||
        r.inspectionDate.includes(q),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, kindFilter, t]);

  // Sort
  const sorted = useMemo(() => {
    const data = [...filtered];
    data.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'inspectionDate':
          cmp = a.inspectionDate.localeCompare(b.inspectionDate);
          break;
        case 'asset':
          cmp = a.asset.localeCompare(b.asset);
          break;
        case 'subAsset':
          cmp = a.subAsset.localeCompare(b.subAsset);
          break;
        case 'type':
          cmp = kindLabel(a.kind).localeCompare(kindLabel(b.kind));
          break;
        case 'defectsCount':
          cmp = (a.hasDefects ? a.defectsCount : -1) - (b.hasDefects ? b.defectsCount : -1);
          break;
        case 'note':
          cmp = (a.note || '').localeCompare(b.note || '');
          break;
        case 'pdfReport':
          cmp = (a.pdfStoragePath ? 1 : 0) - (b.pdfStoragePath ? 1 : 0);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortField, sortDir, t]);

  // Paginate
  const paginated = useMemo(() => {
    const start = page * rowsPerPage;
    return sorted.slice(start, start + rowsPerPage);
  }, [sorted, page, rowsPerPage]);

  const totalPages = Math.ceil(sorted.length / rowsPerPage);

  // Handlers
  const handleSort = (field: ReportSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(0);
  };

  const handleRowClick = (row: ReportListRow) => {
    if (row.link) navigate(row.link);
  };

  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  /** Download a persisted file of the private `reports` bucket (signed URL). */
  const downloadFromStorage = async (storagePath: string, filename: string | null): Promise<boolean> => {
    const { data } = await supabase.storage
      .from('reports')
      .createSignedUrl(storagePath, 3600, { download: filename || true });
    if (!data?.signedUrl) return false;
    const a = document.createElement('a');
    a.href = data.signedUrl;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  };

  const handleDownload = async (e: React.MouseEvent, row: ReportListRow) => {
    e.stopPropagation();
    setDownloadingId(row.key);
    try {
      if (row.kind === 'inspection') {
        // Same as before: the PDF kept by the Results step (step 4). When it is
        // not available on this device, fall back to the persisted file.
        const blob = await getPdfBlob(row.id);
        if (blob) {
          const filename = `Inspection_${row.asset}_${row.subAsset}.pdf`;
          downloadBlob(blob, filename.replace(/\s+/g, '_'));
        } else if (!row.pdfStoragePath || !(await downloadFromStorage(row.pdfStoragePath, null))) {
          alert('No se encontró el PDF generado. Por favor genera el reporte desde la vista de Resultados (Step 4).');
        }
        return;
      }
      if (!row.pdfStoragePath || !(await downloadFromStorage(row.pdfStoragePath, row.filename))) {
        alert(t('reports.registry.fileNotFound'));
      }
    } catch {
      alert(t('reports.registry.downloadError'));
    } finally {
      setDownloadingId(null);
    }
  };

  const refreshLists = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['reports-registry'] }),
      queryClient.invalidateQueries({ queryKey: ['finalized-inspections'] }),
    ]);

  const handleRemove = async (e: React.MouseEvent, row: ReportListRow) => {
    e.stopPropagation();
    if (row.kind !== 'inspection') {
      // Only the registry entry goes away (file + report row); the campaign,
      // repair or wind farm data is not touched.
      if (!row.reportId || !window.confirm(t('reports.registry.deleteConfirm'))) return;
      try {
        await reportsService.deleteRegisteredReport(row.reportId, row.pdfStoragePath);
        await refreshLists();
      } catch {
        alert(t('reports.registry.deleteError'));
      }
      return;
    }
    try {
      // 1. Fetch the report rows linked to this inspection so we can clean up
      //    their PDFs from storage before deleting the DB records.
      const { data: reports } = await supabase
        .from('report')
        .select('storage_path')
        .eq('reference_id', row.id);

      // 2. Remove associated PDFs from the 'reports' bucket. Skip placeholder
      //    paths ('pending/...') since no real file was uploaded for those.
      const paths: string[] = (reports || [])
        .map((r) => r.storage_path)
        .filter((p): p is string => !!p && !p.startsWith('pending/'));
      if (paths.length > 0) {
        await supabase.storage.from('reports').remove(paths);
      }

      // 3. Delete the report records so no orphans remain.
      await supabase.from('report').delete().eq('reference_id', row.id);

      // 4. Send the inspection back to the 'analyze' stage so it no longer
      //    matches stage='report' in the finalized-inspections listing.
      await supabase.from('inspection')
        .update({ stage: 'analyze', completed_at: null })
        .eq('id', row.id);

      // 5. Refresh the list by invalidating the react-query cache instead of
      //    reloading the whole page.
      await refreshLists();
    } catch {
      // Silent: the user prefers a frictionless flow.
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  };

  // Column definitions
  const columns: { field: ReportSortField; label: string; width?: string }[] = [
    { field: 'inspectionDate', label: t('reports.registry.colDate'), width: '130px' },
    { field: 'type', label: t('reports.colType'), width: '170px' },
    { field: 'asset', label: t('reports.colAsset') },
    { field: 'subAsset', label: t('reports.colSubAsset'), width: '100px' },
    { field: 'defectsCount', label: t('reports.colDefects'), width: '80px' },
    { field: 'note', label: t('reports.colNote') },
    { field: 'pdfReport', label: t('reports.colPdf'), width: '130px' },
  ];

  // Render sort indicator
  const SortIcon = ({ field }: { field: ReportSortField }) => {
    if (sortField !== field) return null;
    return sortDir === 'asc' ? (
      <ChevronUp size={12} style={{ marginLeft: 4 }} />
    ) : (
      <ChevronDown size={12} style={{ marginLeft: 4 }} />
    );
  };

  if (isLoading) {
    return (
      <div style={styles.page}>
        <div style={styles.toolbar}>
          <h1 style={styles.title}>{t('page.reports')}</h1>
        </div>
        <div style={styles.content}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} variant="rect" height="52px" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Toolbar */}
      <div style={styles.toolbar}>
        <h1 style={styles.title}>
          {t('page.reports')}
          <span style={styles.countBadge}>{(rows ?? []).length}</span>
        </h1>
        <div style={styles.toolbarRight}>
          <div style={styles.searchContainer}>
            <Search size={16} style={{ color: 'var(--color-neutral-400)', flexShrink: 0 }} />
            <input
              type="text"
              placeholder={t('reports.searchPlaceholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              style={styles.searchInput}
              aria-label={t('reports.searchReports')}
            />
            {search && (
              <button
                style={styles.clearBtn}
                onClick={() => {
                  setSearch('');
                  setPage(0);
                }}
                aria-label="clear"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Type filter chips */}
      {availableKinds.length > 1 && (
        <div style={styles.filterBar} role="tablist" aria-label={t('reports.registry.filterType')}>
          {(['all', ...availableKinds] as (ReportKind | 'all')[]).map((k) => {
            const active = kindFilter === k;
            const count = k === 'all' ? (rows ?? []).length : kindCounts.get(k) ?? 0;
            const Icon = k === 'all' ? null : KIND_STYLE[k].icon;
            return (
              <button
                key={k}
                role="tab"
                aria-selected={active}
                style={active ? styles.filterChipActive : styles.filterChip}
                onClick={() => {
                  setKindFilter(k);
                  setPage(0);
                }}
              >
                {Icon && <Icon size={13} />}
                <span>{k === 'all' ? t('reports.registry.allTypes') : kindLabel(k)}</span>
                <span style={active ? styles.filterCountActive : styles.filterCount}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Table */}
      <div style={styles.content}>
        {sorted.length === 0 ? (
          <EmptyState
            title={t('reports.noFinalized')}
            description={t('reports.noFinalizedDesc')}
          />
        ) : (
          <>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {columns.map((col) => (
                      <th
                        key={col.field}
                        style={{ ...styles.th, width: col.width }}
                        onClick={() => handleSort(col.field)}
                        role="columnheader"
                        aria-sort={
                          sortField === col.field
                            ? sortDir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                        }
                      >
                        <span style={styles.thContent}>
                          {col.label}
                          <SortIcon field={col.field} />
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((row) => (
                    <tr
                      key={row.key}
                      style={{ ...styles.row, cursor: row.link ? 'pointer' : 'default' }}
                      onClick={() => handleRowClick(row)}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.backgroundColor =
                          'rgba(90, 143, 90, 0.04)';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
                      }}
                    >
                      <td style={{ ...styles.td, ...styles.dateText }}>{formatDate(row.inspectionDate)}</td>
                      <td style={styles.td}>
                        {(() => {
                          const ks = KIND_STYLE[row.kind];
                          const Icon = ks.icon;
                          return (
                            <span style={{ ...styles.kindChip, backgroundColor: ks.bg, color: ks.fg }}>
                              <Icon size={12} />
                              {kindLabel(row.kind)}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ ...styles.td, ...styles.assetText }}>{row.asset}</td>
                      <td style={styles.td}>
                        {row.subAsset && row.subAsset !== '—' ? (
                          <span style={styles.subAssetChip}>{row.subAsset}</span>
                        ) : (
                          <span style={styles.muted}>—</span>
                        )}
                      </td>
                      <td style={styles.td}>
                        {row.hasDefects ? (
                          <span style={row.defectsCount > 0 ? styles.defectPillActive : styles.defectPill}>
                            {row.defectsCount}
                          </span>
                        ) : (
                          <span style={styles.muted}>—</span>
                        )}
                      </td>
                      <td style={{ ...styles.td, ...styles.noteText }} title={row.note || undefined}>
                        {row.note || <span style={styles.muted}>—</span>}
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            style={styles.downloadIcon}
                            onClick={(e) => handleDownload(e, row)}
                            disabled={
                              downloadingId === row.key ||
                              (row.kind !== 'inspection' && !row.pdfStoragePath)
                            }
                            aria-label={t('reports.downloadReport')}
                            title={
                              row.kind !== 'inspection' && !row.pdfStoragePath
                                ? t('reports.registry.fileNotFound')
                                : (row.filename ?? undefined)
                            }
                          >
                            {downloadingId === row.key ? (
                              <Loader2 size={18} style={{ animation: 'spin 1s linear infinite', color: '#5A8F5A' }} />
                            ) : (
                              <Download
                                size={18}
                                color={row.kind !== 'inspection' && !row.pdfStoragePath ? '#ccc' : '#5A8F5A'}
                              />
                            )}
                          </button>
                          {role !== 'supervisor' && (
                          <button
                            style={styles.downloadIcon}
                            onClick={(e) => handleRemove(e, row)}
                            aria-label={t('reports.registry.remove')}
                          >
                            <Trash2 size={16} color="#999" />
                          </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={styles.pagination}>
              <span style={styles.rowsPerPageLabel}>{t('reports.rowsPerPage')}</span>
              <div style={styles.rowsPerPage}>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setPage(0);
                  }}
                  style={styles.select}
                  aria-label={t('pagination.rowsPerPage')}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div style={styles.pageInfo}>
                {page * rowsPerPage + 1}–{Math.min((page + 1) * rowsPerPage, sorted.length)} {t('general.of')}{' '}
                {sorted.length}
              </div>
              <button
                style={styles.pageBtn}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                aria-label={t('general.previous')}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                style={styles.pageBtn}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                aria-label={t('general.next')}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  page: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    fontFamily: 'var(--font-family-sans)',
    backgroundColor: 'var(--color-neutral-50)',
  },
  countBadge: {
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    color: '#3F6B3F',
    backgroundColor: 'rgba(90, 143, 90, 0.10)',
    borderRadius: '12px',
    padding: '2px 10px',
  },
  clearBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: 'var(--color-neutral-400)',
    cursor: 'pointer',
    padding: 0,
  },
  filterBar: {
    display: 'flex',
    gap: 'var(--space-2)',
    flexWrap: 'wrap',
    padding: 'var(--space-3) var(--space-5) 0',
    flexShrink: 0,
  },
  filterChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    borderRadius: '20px',
    border: '1px solid var(--color-neutral-200)',
    backgroundColor: 'var(--color-neutral-0)',
    color: 'var(--color-neutral-600)',
    fontSize: 'var(--text-xs)',
    fontWeight: 500,
    fontFamily: 'var(--font-family-sans)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  filterChipActive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    borderRadius: '20px',
    border: '1px solid #5A8F5A',
    backgroundColor: 'rgba(90, 143, 90, 0.08)',
    color: '#3F6B3F',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    fontFamily: 'var(--font-family-sans)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  filterCount: {
    fontSize: '10px',
    fontWeight: 600,
    padding: '0 6px',
    borderRadius: '10px',
    backgroundColor: 'var(--color-neutral-100)',
    color: 'var(--color-neutral-500)',
  },
  filterCountActive: {
    fontSize: '10px',
    fontWeight: 600,
    padding: '0 6px',
    borderRadius: '10px',
    backgroundColor: 'rgba(90, 143, 90, 0.16)',
    color: '#3F6B3F',
  },
  dateText: {
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--color-neutral-600)',
  },
  assetText: {
    fontWeight: 600,
    color: '#111827',
  },
  subAssetChip: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '6px',
    fontSize: 'var(--text-xs)',
    fontWeight: 500,
    backgroundColor: 'var(--color-neutral-100)',
    color: 'var(--color-neutral-700)',
  },
  defectPill: {
    display: 'inline-block',
    minWidth: '24px',
    textAlign: 'center',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    backgroundColor: 'var(--color-neutral-100)',
    color: 'var(--color-neutral-500)',
  },
  defectPillActive: {
    display: 'inline-block',
    minWidth: '24px',
    textAlign: 'center',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    backgroundColor: 'rgba(217, 119, 6, 0.10)',
    color: '#92400E',
  },
  noteText: {
    color: 'var(--color-neutral-600)',
    maxWidth: '340px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  muted: {
    color: 'var(--color-neutral-400)',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 'var(--space-4) var(--space-5)',
    borderBottom: '1px solid var(--color-neutral-100)',
    flexShrink: 0,
    gap: 'var(--space-3)',
    flexWrap: 'wrap',
  },
  toolbarRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
    flexWrap: 'wrap',
  },
  title: {
    margin: 0,
    fontSize: 'var(--text-xl)',
    fontWeight: 700,
    color: '#111827',
    borderLeft: '4px solid #5A8F5A',
    paddingLeft: '12px',
  },
  kindSelect: {
    padding: 'var(--space-2) var(--space-4)',
    fontSize: 'var(--text-sm)',
    fontFamily: 'var(--font-family-sans)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: '20px',
    backgroundColor: 'var(--color-neutral-0)',
    color: 'var(--color-neutral-800)',
    cursor: 'pointer',
  },
  kindChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '3px 10px',
    borderRadius: '12px',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    backgroundColor: 'rgba(90, 143, 90, 0.10)',
    color: '#3F6B3F',
  },
  searchContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-2)',
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: '20px',
    border: '1px solid var(--color-neutral-200)',
    backgroundColor: 'var(--color-neutral-0)',
    minWidth: '250px',
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    fontSize: 'var(--text-sm)',
    fontFamily: 'var(--font-family-sans)',
    flex: 1,
    color: 'var(--color-neutral-800)',
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    overflow: 'auto',
    padding: 'var(--space-4) var(--space-5) var(--space-5)',
  },
  tableWrapper: {
    overflowX: 'auto',
    backgroundColor: 'var(--color-neutral-0)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
    borderBottom: 'none',
    boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    backgroundColor: 'var(--color-neutral-0)',
  },
  th: {
    textAlign: 'left',
    padding: 'var(--space-3) var(--space-4)',
    fontSize: '11px',
    fontWeight: 600,
    color: 'var(--color-neutral-500)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    backgroundColor: 'var(--color-neutral-50)',
    borderBottom: '1px solid var(--color-neutral-200)',
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
  },
  thContent: {
    display: 'inline-flex',
    alignItems: 'center',
  },
  row: {
    cursor: 'pointer',
    borderBottom: '1px solid var(--color-neutral-100)',
    transition: 'background-color var(--duration-fast) var(--easing-default)',
  },
  td: {
    padding: 'var(--space-3) var(--space-4)',
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-800)',
    whiteSpace: 'nowrap',
  },
  downloadIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
  },
  pagination: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 'var(--space-3)',
    padding: 'var(--space-3) var(--space-4)',
    backgroundColor: 'var(--color-neutral-0)',
    border: '1px solid var(--color-neutral-200)',
    borderTop: '1px solid var(--color-neutral-100)',
    borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-600)',
  },
  rowsPerPageLabel: {
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-600)',
  },
  rowsPerPage: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  select: {
    padding: '4px 8px',
    fontSize: 'var(--text-sm)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-sm)',
    fontFamily: 'var(--font-family-sans)',
    backgroundColor: 'var(--color-neutral-0)',
    color: 'var(--color-neutral-600)',
  },
  pageInfo: {
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-600)',
  },
  pageBtn: {
    width: '28px',
    height: '28px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: 'var(--color-neutral-0)',
    cursor: 'pointer',
    fontSize: 'var(--text-base)',
    color: 'var(--color-neutral-600)',
  },
};
