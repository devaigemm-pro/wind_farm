import type { TranslationMap } from './types';

export const uploadsTranslations: TranslationMap = {
  'uploads.turbine': { en: 'Inspection / Turbine', es: 'Inspección / Turbina' },
  'uploads.farm': { en: 'Wind Farm', es: 'Parque' },
  'uploads.photos': { en: 'Photos', es: 'Fotos' },
  'uploads.uploadedBy': { en: 'Uploaded by', es: 'Cargado por' },
  'uploads.date': { en: 'Date', es: 'Fecha' },
  'uploads.status': { en: 'Status', es: 'Estado' },
  'uploads.statusInProgress': { en: 'In progress', es: 'En progreso' },
  'uploads.statusUploaded': { en: 'Uploaded', es: 'Cargadas' },
  'uploads.noFound': { en: 'No uploads found', es: 'No hay cargas' },
  'uploads.noFoundDesc': {
    en: 'Photo syncs from the drone agent will appear here.',
    es: 'Las sincronizaciones de fotos del agente de drone aparecerán aquí.',
  },
  'uploads.moreTurbines': { en: 'more', es: 'más' },
  // Repair campaign import (Excel)
  'uploads.importRepair': {
    en: 'Upload repair campaign',
    es: 'Cargar campaña de reparación',
  },
  'uploads.importRepairHint': {
    en: 'Upload an .xlsx file with defects to build a repair campaign.',
    es: 'Sube un archivo .xlsx con defectos para armar una campaña de reparación.',
  },
  'uploads.importing': { en: 'Processing…', es: 'Procesando…' },
  'uploads.importSuccess': {
    en: '{ok} defects loaded in {campaigns} campaign(s)',
    es: '{ok} defectos cargados en {campaigns} campaña(s)',
  },
  'uploads.importPartial': {
    en: '{ok} OK, {errors} with error',
    es: '{ok} OK, {errors} con error',
  },
  'uploads.importFailed': {
    en: 'Could not process the file',
    es: 'No se pudo procesar el archivo',
  },
  'uploads.importErrors': { en: 'Rows with error', es: 'Filas con error' },
  'uploads.importRow': { en: 'Row', es: 'Fila' },
  // Defect import target (park + turbine combobox)
  'uploads.turbineLabel': { en: 'Turbine', es: 'Turbina' },
  'uploads.selectFarm': { en: 'Select wind farm', es: 'Selecciona parque' },
  'uploads.selectTurbine': { en: 'Select turbine', es: 'Selecciona turbina' },
  'uploads.pickFarmTurbineFirst': {
    en: 'Select a wind farm and turbine before importing.',
    es: 'Selecciona parque y turbina antes de importar.',
  },
  'uploads.downloadTemplate': { en: 'Download template', es: 'Descargar plantilla' },
  'uploads.downloadTemplateHint': {
    en: 'Download an empty .xlsx template with the expected columns.',
    es: 'Descarga una plantilla .xlsx vacía con las columnas esperadas.',
  },
  // ─── Turbine bulk import (Excel) ─────────────────────────────────────────────
  'uploads.tabTurbines': { en: 'Turbines', es: 'Turbinas' },
  'uploads.turbinesImportTitle': {
    en: 'Bulk upload turbines + blades',
    es: 'Carga masiva de turbinas + palas',
  },
  'uploads.turbinesImportHint': {
    en: 'Upload an .xlsx file — each row is a turbine with its 3 blades.',
    es: 'Sube un archivo .xlsx — cada fila es una turbina con sus 3 palas.',
  },
  'uploads.pickFarmFirst': {
    en: 'Select a wind farm before importing.',
    es: 'Selecciona un parque antes de importar.',
  },
  'uploads.importTurbines': { en: 'Upload spreadsheet', es: 'Cargar planilla' },
  'uploads.turbinesImportSuccess': {
    en: '{created} turbine(s) created',
    es: '{created} turbina(s) creada(s)',
  },
  'uploads.turbinesImportPartial': {
    en: '{created} created, {failed} failed',
    es: '{created} creadas, {failed} fallidas',
  },
  'uploads.turbinesImportFailed': {
    en: 'Could not process the file',
    es: 'No se pudo procesar el archivo',
  },
  // ─── Two-tab layout ─────────────────────────────────────────────────────────
  'uploads.tabPhotos': { en: 'Inspection photos', es: 'Fotos a inspección' },
  'uploads.pageSubtitle': {
    en: 'Upload inspection photos, defect spreadsheets and turbine lists.',
    es: 'Sube fotos de inspección, planillas de defectos y listados de turbinas.',
  },
  'uploads.recentUploads': { en: 'Uploads', es: 'Cargas' },
  'uploads.photosPanelHint': {
    en: 'Choose campaign, blade and face, then drop the photos.',
    es: 'Elige campaña, pala y cara, y luego suelta las fotos.',
  },
  'uploads.selectXlsx': { en: 'Select .xlsx file', es: 'Seleccionar archivo .xlsx' },
  'uploads.tabDefects': { en: 'Defects upload', es: 'Carga de defectos' },
  'uploads.campaign': { en: 'Campaign', es: 'Campaña' },
  // Photo upload panel
  'uploads.uploadPhotosTitle': { en: 'Upload photos', es: 'Cargar fotos' },
  'uploads.selectCampaign': { en: 'Select campaign', es: 'Selecciona campaña' },
  'uploads.selectBlade': { en: 'Select blade', es: 'Selecciona pala' },
  'uploads.selectFace': { en: 'Select face', es: 'Selecciona cara' },
  'uploads.blade': { en: 'Blade', es: 'Pala' },
  'uploads.face': { en: 'Face', es: 'Cara' },
  'uploads.bladePosition': { en: 'Blade {n}', es: 'Pala {n}' },
  'uploads.dragAndDrop': {
    en: 'Drag & drop photos here, or click to select',
    es: 'Arrastra y suelta las fotos aquí, o haz clic para seleccionar',
  },
  'uploads.dropHere': { en: 'Drop the photos here', es: 'Suelta las fotos aquí' },
  'uploads.addPhotos': { en: 'Add photos', es: 'Agregar fotos' },
  'uploads.pickCampaignFirst': {
    en: 'Select a campaign, blade and face before uploading.',
    es: 'Selecciona campaña, pala y cara antes de subir.',
  },
  'uploads.uploadingPhotos': { en: 'Uploading photos…', es: 'Subiendo fotos…' },
  'uploads.uploadPhotosSuccess': {
    en: '{n} photo(s) uploaded',
    es: '{n} foto(s) cargada(s)',
  },
  'uploads.uploadPhotosFailed': {
    en: 'Some photos could not be uploaded',
    es: 'No se pudieron subir algunas fotos',
  },
  'uploads.noBlades': {
    en: 'No blades registered for this campaign yet.',
    es: 'Aún no hay palas registradas para esta campaña.',
  },
  // Defects import summary
  'uploads.importSummaryTitle': { en: 'Import summary', es: 'Resumen de importación' },
  'uploads.summaryTotal': { en: 'Total rows', es: 'Filas totales' },
  'uploads.summaryOk': { en: 'Rows OK', es: 'Filas OK' },
  'uploads.summaryErrors': { en: 'Rows with error', es: 'Filas con error' },
  'uploads.affectedCampaigns': {
    en: 'Affected repair campaigns',
    es: 'Campañas de reparación afectadas',
  },
  'uploads.noImportYet': {
    en: 'Upload an .xlsx spreadsheet to import defects and build repair campaigns.',
    es: 'Sube una planilla .xlsx para importar defectos y armar campañas de reparación.',
  },
  'uploads.viewRepair': { en: 'View repair', es: 'Ver reparación' },
  // Defects import history (persistent)
  'uploads.importHistory': { en: 'Import history', es: 'Historial de cargas' },
  'uploads.importHistoryEmpty': {
    en: 'No imports have been recorded yet.',
    es: 'Aún no se ha registrado ninguna carga.',
  },
  'uploads.histFile': { en: 'File', es: 'Archivo' },
  'uploads.histUploadedBy': { en: 'Uploaded by', es: 'Cargado por' },
  'uploads.histTotal': { en: 'Total', es: 'Total' },
  'uploads.histOk': { en: 'OK', es: 'OK' },
  'uploads.histErrors': { en: 'Errors', es: 'Errores' },
  'uploads.histDate': { en: 'Date', es: 'Fecha' },
  'uploads.importDetailTitle': { en: 'Import detail', es: 'Detalle de la carga' },
  'uploads.backToHistory': { en: 'Back to history', es: 'Volver al historial' },
  'uploads.rowStatus': { en: 'Status', es: 'Estado' },
  'uploads.rowReason': { en: 'Reason', es: 'Motivo' },
  'uploads.rowLocation': { en: 'Location', es: 'Ubicación' },
  'uploads.rowIdentifier': { en: 'Identifier', es: 'Identificador' },
  'uploads.rowSerial': { en: 'Blade serial', es: 'Serial pala' },
  'uploads.rowSide': { en: 'Side', es: 'Lado' },
  'uploads.rowType': { en: 'Type', es: 'Tipo' },
  'uploads.rowNumber': { en: 'Row', es: 'Fila' },
  'uploads.statusOk': { en: 'OK', es: 'OK' },
  'uploads.statusError': { en: 'Error', es: 'Error' },
  'uploads.importRowsEmpty': {
    en: 'This import has no snapshot rows.',
    es: 'Esta carga no tiene filas guardadas.',
  },
};
