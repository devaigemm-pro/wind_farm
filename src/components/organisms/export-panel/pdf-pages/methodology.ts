import { supabase } from '@/lib/supabase';
import { fullName } from '@/utils/fullName';
import { PDF_COLORS } from '../pdfDrawing';
import type { InspectionPdfContext, JsPDFWithAutoTable } from './context';

export async function renderMethodology(pdf: InspectionPdfContext): Promise<void> {
  const { defects, language, t, autoTable, doc, pageH, margin, contentW, sectionTitle, subTitle, newPage } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 5: 2. Methodology
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
  y = sectionTitle(t.methodology, y);
  y += 2;

  // 2.1
  y = subTitle(t.methodSoftware, y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PDF_COLORS.darkText);
  const softwareText = language === 'es'
    ? 'CORE Insight es una plataforma de software para la inspección digital de palas de aerogeneradores que utiliza drones para detecta defectos estructurales.'
    : 'CORE Insight is a software platform for digital wind turbine blade inspection that uses drones to detect structural defects.';
  const lines1 = doc.splitTextToSize(softwareText, contentW);
  doc.text(lines1, margin, y);
  y += lines1.length * 4.5 + 6;

  // 2.2
  y = subTitle(t.methodAcquisition, y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PDF_COLORS.darkText);
  const acqText = language === 'es'
    ? 'Los datos se adquieren mediante vuelos de dron planificados con rutas de vuelo optimizadas para capturar todas las superficies de las palas con alta resolución.'
    : 'Data is acquired through planned drone flights with optimized flight paths to capture all blade surfaces at high resolution.';
  const lines2 = doc.splitTextToSize(acqText, contentW);
  doc.text(lines2, margin, y);
  y += lines2.length * 4.5 + 6;

  // 2.3
  y = subTitle(t.methodProcessing, y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PDF_COLORS.darkText);
  const procText = language === 'es'
    ? 'El procesamiento de datos incluye la detección de defectos mediante inspección, revisión y validación por parte de ingenieros certificados.'
    : 'Data processing includes defect detection through inspection, review and validation by certified engineers.';
  const lines3 = doc.splitTextToSize(procText, contentW);
  doc.text(lines3, margin, y);
  y += lines3.length * 4.5 + 8;

  // 2.4 Definitions table
  y = subTitle(t.methodDefinitions, y);
  const defRows = language === 'es'
    ? [
        ['SS', 'Lado de succión (Suction Side)'],
        ['PS', 'Lado de presión (Pressure Side)'],
        ['LE', 'Borde de ataque (Leading Edge)'],
        ['TE', 'Borde de fuga (Trailing Edge)'],
        ['SMT', 'Montaje superior (Surface Mount)'],
        ['LPS', 'Sistema de protección contra rayos'],
      ]
    : [
        ['SS', 'Suction Side'],
        ['PS', 'Pressure Side'],
        ['LE', 'Leading Edge'],
        ['TE', 'Trailing Edge'],
        ['SMT', 'Surface Mount'],
        ['LPS', 'Lightning Protection System'],
      ];

  autoTable(doc, {
    startY: y,
    head: [[language === 'es' ? 'Término' : 'Term', language === 'es' ? 'Definición' : 'Definition']],
    body: defRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
    margin: { left: margin, right: margin },
    tableWidth: contentW * 0.7,
  });
  {
    const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
    y = fy ? fy + 8 : y + 50;
  }

  // 2.5 Categorization table
  if (y > pageH - 80) { newPage(); y = 28; }
  y = subTitle(t.methodCategorization, y);
  const catRows = language === 'es'
    ? [
        ['1', 'Cosmetica', 'Daño superficial sin impacto estructural', 'Turbina continua en operación. Sin acción requerida.'],
        ['2', 'Menor', 'Daño menor con bajo riesgo', 'Turbina continua en operación. Planificar solo si hay otros daños a reparar. En caso de no realizar reparación, monitorear anualmente.'],
        ['3', 'Moderada', 'Daño menor, sin compromiso estructural.', 'Turbina continua en operación. Planificar reparacion de daños en los proximos 3 meses. En caso de no realizar reparación, monitorear cada 3 meses.'],
        ['4', 'Mayor', 'Daño significativo sin compromiso de operación de la turbina durante los proximos 3 meses. Requiere pronta atención.', 'Turbina continua en operación. Requiere soporte tecnico especializado de palas y planificar reparacion de daños inmediata. En caso de no realizar reparacion, monitorear mensualmente.'],
        ['5', 'Critico', 'Daño severo que requiere accion inmediata.', 'Detener inmediata el Aerogenerador. ¡Seguridad no garantizada! Reparación urgente.'],
      ]
    : [
        ['1', 'Cosmetic', 'Superficial damage with no structural impact', 'Turbine continues in operation. No action required.'],
        ['2', 'Minor', 'Minor damage with low risk', 'Turbine continues in operation. Plan only if there are other damages to repair. If no repair, monitor annually.'],
        ['3', 'Moderate', 'Minor damage, no structural compromise.', 'Turbine continues in operation. Plan damage repair within 3 months. If no repair, monitor every 3 months.'],
        ['4', 'Major', 'Significant damage without compromising turbine operation for the next 3 months. Requires prompt attention.', 'Turbine continues in operation. Requires specialized blade technical support and plan immediate damage repair. If no repair, monitor monthly.'],
        ['5', 'Critical', 'Severe damage requiring immediate action.', 'Immediately stop the Wind Turbine. Safety not guaranteed! Urgent repair.'],
      ];

  autoTable(doc, {
    startY: y,
    head: [['Cat', language === 'es' ? 'Severidad' : 'Severity', language === 'es' ? 'Tipo de daño' : 'Damage type', language === 'es' ? 'Acción requerida' : 'Required action']],
    body: catRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: PDF_COLORS.tableHeaderGray, textColor: 255, fontStyle: 'bold' },
    bodyStyles: { textColor: [0, 0, 0] },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const catNum = parseInt((data.row.raw as string[])[0] as string, 10);
        // Row colors from reference image: teal 1-2, amber 3, orange 4, red 5
        const rowColors: Record<number, [number, number, number]> = {
          1: [0, 139, 148],    // teal/cyan
          2: [0, 139, 148],    // teal/cyan
          3: [255, 179, 0],    // amber/gold
          4: [255, 140, 0],    // orange
          5: [255, 0, 0],      // red
        };
        if (rowColors[catNum]) {
          data.cell.styles.fillColor = rowColors[catNum];
          data.cell.styles.textColor = [255, 255, 255];
        }
        if (data.column.index === 0) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 14;
        }
        if (data.column.index === 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (data.section === 'head') {
        data.cell.styles.fillColor = [160, 160, 160];
        data.cell.styles.textColor = [255, 255, 255];
      }
    },
    margin: { left: margin, right: margin },
  });

  pdf.y = y;
}

export async function renderInspectionDetails(pdf: InspectionPdfContext): Promise<void> {
  const { t, autoTable, doc, margin, contentW, dateStr, nowStr, inspectedByName, sectionTitle, subTitle, newPage } = pdf;
  // ═══════════════════════════════════════════════════════════════════════
  // PAGE 6: 3. Inspection Details
  // ═══════════════════════════════════════════════════════════════════════
  newPage();
  let y = 28;
  y = sectionTitle(t.inspectionDetails, y);
  y += 2;

  // 3.1 Operational Summary
  y = subTitle(t.opSummary, y);
  autoTable(doc, {
    startY: y,
    body: [
      [t.inspMethod, 'CORE Insight'],
      [t.inspectedOn, dateStr],
      [t.inspectedBy, inspectedByName],
      [t.avgGSD, '0.07 cm/pixel'],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
    margin: { left: margin, right: margin },
    tableWidth: contentW * 0.7,
    theme: 'grid',
  });
  {
    const fy = (doc as JsPDFWithAutoTable).lastAutoTable?.finalY;
    y = fy ? fy + 12 : y + 40;
  }

  // 3.2 Report Details
  // Get current user's full name — prefer the profile (name + last_name),
  // fall back to auth metadata, then email.
  let userFullName = 'Inspector';
  try {
    const { data: authUser } = await supabase.auth.getUser();
    if (authUser?.user) {
      // 1) Try the user's profile (name + last_name).
      const { data: profile } = await supabase
        .from('profiles')
        .select('name, last_name')
        .eq('id', authUser.user.id)
        .single();
      if (profile?.name) {
        userFullName = fullName(profile);
      } else {
        // 2) Fall back to auth metadata.
        const meta = authUser.user.user_metadata || {};
        if (meta.full_name) {
          userFullName = meta.full_name;
        } else if (meta.name) {
          userFullName = meta.name;
        } else if (meta.first_name || meta.last_name) {
          userFullName = `${meta.first_name || ''} ${meta.last_name || ''}`.trim();
        }
      }
      // 3) Only fall back to email if nothing else available.
      if (userFullName === 'Inspector' && authUser.user.email) {
        userFullName = authUser.user.email.split('@')[0] || authUser.user.email;
      }
    }
  } catch { /* fallback to 'Inspector' */ }

  y = subTitle(t.reportDetails, y);
  autoTable(doc, {
    startY: y,
    body: [
      [t.reportDate, nowStr],
      [t.generatedByLabel, userFullName],
      [t.analyzedBy, userFullName],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
    margin: { left: margin, right: margin },
    tableWidth: contentW * 0.7,
    theme: 'grid',
  });

  pdf.y = y;
}
