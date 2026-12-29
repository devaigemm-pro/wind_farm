import type { jsPDF as JsPDF } from 'jspdf';
import type { ExportPanelProps } from '../../ExportPanel';
import type { ResultsDefect } from '@/types';
import type { texts } from '../exportTexts';

/** jsPDF instance augmented by jspdf-autotable with the last-table position. */
export type JsPDFWithAutoTable = JsPDF & { lastAutoTable?: { finalY: number } };


/** Shared state of one inspection-PDF build. Page renderers read it and advance `y` / `pageNum`. */
export interface InspectionPdfContext
  extends Pick<
    ExportPanelProps,
    'inspectionId' | 'defects' | 'turbineName' | 'windFarmName' | 'blades' | 'bladeLength' | 'inspectionDate' | 'windFarmCoords' | 'windFarmId' | 'turbineId'
  > {
  language: 'en' | 'es';
  includeDetails: boolean;
  resolvedFilter: 'all' | 'resolved' | 'unresolved';
  selectedCategories: Set<number>;
  selectedTypes: Set<string>;
  pdfBlobUrl: string | null;
  setGenerateError: (v: string | null) => void;
  setIsGenerating: (v: boolean) => void;
  setLastGeneratedAt: (v: string | null) => void;
  setPdfBlobUrl: (v: string | null) => void;
  setPreviousReportPath: (v: string | null) => void;
  filtered: ResultsDefect[];
  bladeOrder: Record<string, number>;
  t: (typeof texts)['es'];
  bladeSvgText: string | null;
  bladePng: string | null;
  appBaseUrl: string;
  doc: JsPDF;
  pageW: number;
  pageH: number;
  margin: number;
  contentW: number;
  now: Date;
  dateStr: string;
  nowStr: string;
  inspectedByName: string;
  bladeSerials: Record<string, string>;
  primarySerial: string;
  addHeaderFooter: (pg: number) => void;
  newPage: () => void;
  sectionTitle: (title: string, y: number) => number;
  subTitle: (title: string, y: number) => number;
  autoTable: typeof import('jspdf-autotable').default;
  bladeLetters: string[];
  y: number;
  pageNum: number;
}
