// Page renderers of the inspection PDF, one module per section.
export type { InspectionPdfContext } from './pdf-pages/context';
export { renderCover, renderToc } from './pdf-pages/cover';
export { renderExecutiveSummary, renderDefectAnalysis } from './pdf-pages/summary';
export { renderMethodology, renderInspectionDetails } from './pdf-pages/methodology';
export { renderTurbineInformation } from './pdf-pages/turbine';
export { renderResultsByBlade } from './pdf-pages/results';
export { renderDefectDetails } from './pdf-pages/details';
