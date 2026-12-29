import type { RepairTree } from '@/services/repair.service';
import { registerReportInBackground } from '@/services/reportRegistry.service';

const BLADE_LABELS: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C' };

const orDash = (v: string | number | null | undefined): string | number =>
  v == null || v === '' ? '-' : v;

const safe = (s: string) => s.replace(/[^\w.-]+/g, '_');

/**
 * Builds and downloads an .xlsx with one row per defect of the repair campaign:
 * defect, turbine, blade, side, type, initial category (repair.start_category)
 * and final category (repair.final_category).
 */
export async function downloadRepairCategoryReportXlsx(
  tree: RepairTree,
  opts: {
    turbineName: string | null;
    campaignName: string | null;
    technicians: { id: string; name: string }[];
    windFarmName: string | null;
    t: (key: string) => string;
    formatType: (type: string) => string;
    /** Repair campaign id → reference_id in the report registry (skipped when absent). */
    campaignId?: string;
  },
): Promise<void> {
  const { t, turbineName, formatType, campaignName, windFarmName, technicians } = opts;
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(t('repair.exportSheet'));

  ws.columns = [
    { header: t('repair.exportCol.campaign'), key: 'campaign', width: 24 },
    { header: t('repair.exportCol.windFarm'), key: 'windFarm', width: 24 },
    { header: t('repair.exportCol.defect'), key: 'defect', width: 16 },
    { header: t('repair.exportCol.turbine'), key: 'turbine', width: 18 },
    { header: t('repair.exportCol.blade'), key: 'blade', width: 12 },
    { header: t('repair.exportCol.bladeSerial'), key: 'bladeSerial', width: 18 },
    { header: t('repair.exportCol.side'), key: 'side', width: 14 },
    { header: t('repair.exportCol.type'), key: 'type', width: 24 },
    { header: t('repair.exportCol.startCategory'), key: 'start', width: 18 },
    { header: t('repair.exportCol.finalCategory'), key: 'final', width: 18 },
    { header: t('repair.exportCol.progress'), key: 'progress', width: 14 },
    { header: t('repair.exportCol.technician'), key: 'technician', width: 24 },
  ];
  ws.getRow(1).font = { bold: true };

  for (const node of tree) {
    const d = node.defect;
    ws.addRow({
      campaign: orDash(campaignName),
      windFarm: orDash(windFarmName),
      defect: orDash(d.defectNumber ?? d.defectIdentifier),
      turbine: orDash(d.turbineName ?? turbineName),
      blade: orDash(BLADE_LABELS[d.bladePosition]),
      bladeSerial: orDash(d.bladeSerial),
      side: orDash(d.side),
      type: orDash(d.type ? formatType(d.type) : null),
      // Same source as the screen: initial category = defect severity.
      start: orDash(node.defect.severity || node.startCategory),
      final: orDash(node.finalCategory),
      progress: node.progressPercent == null ? '-' : `${node.progressPercent}%`,
      technician: orDash(
        technicians.find((x) => x.id === node.assignedTechnicianId)?.name ?? node.technicianName,
      ),
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `reporte-categorias_${safe(turbineName ?? 'turbina')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  // Keep a copy in the report registry (/inspections/reports). Best-effort.
  if (opts.campaignId) {
    registerReportInBackground({ type: 'repair_category_xlsx', referenceId: opts.campaignId, blob, filename });
  }
}
