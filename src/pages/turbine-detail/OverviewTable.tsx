import { useLanguage } from '@/components/design-system';
import { C,  table, th, td } from '../TurbineDetail.styles';

// ─── Overview table ──────────────────────────────────────────────────────────
export function OverviewTable({ typeBreakdown, catCounts, totalDefects }: { typeBreakdown: { type: string; total: number; cat5: number; cat4: number; cat3: number; cat2: number; cat1: number }[]; catCounts: Record<number, number>; totalDefects: number }) {
  const { t } = useLanguage();
  const hdr = [
    { l: `${t('turbineDetail.cat')} 5`, c: C.cat5 }, { l: `${t('turbineDetail.cat')} 4`, c: C.cat4 },
    { l: `${t('turbineDetail.cat')} 3`, c: C.cat3 }, { l: `${t('turbineDetail.cat')} 2`, c: C.cat2 }, { l: `${t('turbineDetail.cat')} 1`, c: C.cat1 },
  ];
  const tint = ['#FDECEC', '#FDF0E6', '#FEF6E6', '#E9F6F5', '#E6F5F3'];
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={table}>
        <thead>
          <tr>
            <th style={{ ...th, background: C.muted, color: '#fff' }}>{t('page.defects')}</th>
            <th style={{ ...th, background: C.muted, color: '#fff' }}>Total/{t('table.type')}</th>
            {hdr.map((h) => <th key={h.l} style={{ ...th, background: h.c, color: '#fff' }}>{h.l}</th>)}
          </tr>
        </thead>
        <tbody>
          {typeBreakdown.map((r) => (
            <tr key={r.type}>
              <td style={td}>{r.type}</td>
              <td style={{ ...td, fontWeight: 700 }}>{r.total}</td>
              <td style={{ ...td, background: tint[0], textAlign: 'center' }}>{r.cat5}</td>
              <td style={{ ...td, background: tint[1], textAlign: 'center' }}>{r.cat4}</td>
              <td style={{ ...td, background: tint[2], textAlign: 'center' }}>{r.cat3}</td>
              <td style={{ ...td, background: tint[3], textAlign: 'center' }}>{r.cat2}</td>
              <td style={{ ...td, background: tint[4], textAlign: 'center' }}>{r.cat1}</td>
            </tr>
          ))}
          <tr>
            <td style={{ ...td, fontWeight: 700, color: C.blue, background: '#F0FBFA' }}>Total/{t('table.category')}</td>
            <td style={{ ...td, fontWeight: 700, color: C.blue, background: '#F0FBFA' }}>{totalDefects}</td>
            <td style={{ ...td, fontWeight: 700, textAlign: 'center', background: C.cat5, color: '#fff' }}>{catCounts[5]}</td>
            <td style={{ ...td, fontWeight: 700, textAlign: 'center', background: C.cat4, color: '#fff' }}>{catCounts[4]}</td>
            <td style={{ ...td, fontWeight: 700, textAlign: 'center', background: C.cat3, color: '#fff' }}>{catCounts[3]}</td>
            <td style={{ ...td, fontWeight: 700, textAlign: 'center', background: C.cat2, color: '#fff' }}>{catCounts[2]}</td>
            <td style={{ ...td, fontWeight: 700, textAlign: 'center', background: C.cat1, color: '#fff' }}>{catCounts[1]}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
