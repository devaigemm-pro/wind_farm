import { Pencil } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import { type TurbineDefect } from '@/hooks/useTurbineInspection';
import { C, table, th, td, badge, editBtnStyle } from '../TurbineDetail.styles';

// ─── Details table ───────────────────────────────────────────────────────────
export function DetailsTable({ defects, selectedId, onSelect, onEdit, resolvedMap, onResolvedToggle, readonly = false }: { defects: TurbineDefect[]; selectedId: string | null; onSelect: (id: string) => void; onEdit: (id: string) => void; resolvedMap: Record<string, boolean>; onResolvedToggle: (id: string) => void; readonly?: boolean }) {
  const { t } = useLanguage();
  const catColor = (c: number) => c === 5 ? C.cat5 : c === 4 ? C.cat4 : c === 3 ? C.cat3 : c === 2 ? C.cat2 : C.cat1;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={table}>
        <thead>
          <tr>
            {[t('table.id'), t('table.type'), t('table.category'), t('table.blade'), t('table.side'), 'Root (m)', 'Size (cm)', t('table.resolved'), ...(readonly ? [] : [t('button.edit')])].map((h) => (
              <th key={h} style={{ ...th, background: 'var(--color-neutral-100)', color: C.muted }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {defects.map((d) => (
            <tr
              key={d.displayId}
              id={`defect-row-${d.displayId}`}
              onClick={() => onSelect(d.displayId)}
              style={{
                cursor: 'pointer',
                backgroundColor: selectedId === d.displayId ? 'rgba(76, 175, 80, 0.12)' : undefined,
                transition: 'background-color 0.15s',
              }}
            >
              <td style={td}>{d.displayId}</td>
              <td style={td}>{d.type}</td>
              <td style={{ ...td, textAlign: 'center' }}>
                <span style={{ ...badge, background: catColor(d.cat) }}>{d.cat}</span>
              </td>
              <td style={td}>{d.blade}</td>
              <td style={td}>{d.side}</td>
              <td style={td}>{d.root}</td>
              <td style={td}>{d.size}</td>
              <td style={{ ...td, textAlign: 'center' }}>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); if (!readonly) onResolvedToggle(d.displayId); }}
                  aria-label={resolvedMap[d.displayId] ? t('defectSidebar.markUnresolved') : t('defectSidebar.markResolved')}
                  aria-pressed={resolvedMap[d.displayId] ?? false}
                  disabled={readonly}
                  style={{
                    position: 'relative',
                    width: '36px',
                    height: '20px',
                    borderRadius: '10px',
                    backgroundColor: resolvedMap[d.displayId] ? '#27AE60' : '#BDBDBD',
                    cursor: readonly ? 'default' : 'pointer',
                    transition: 'background-color 0.2s',
                    border: 'none',
                    padding: 0,
                    display: 'inline-block',
                    verticalAlign: 'middle',
                    opacity: readonly ? 0.7 : 1,
                  }}
                >
                  <span style={{
                    position: 'absolute',
                    top: '2px',
                    left: resolvedMap[d.displayId] ? '18px' : '2px',
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--color-neutral-0)',
                    transition: 'left 0.2s',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  }} />
                </button>
              </td>
              {!readonly && (
                <td style={td}>
                  <button
                    onClick={(e) => { e.stopPropagation(); onEdit(d.id); }}
                    style={editBtnStyle}
                    title={t('button.edit')}
                  >
                    <Pencil size={14} color={C.blue} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
