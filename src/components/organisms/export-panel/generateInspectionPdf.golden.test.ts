import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Golden test: the PDF bytes produced by generateInspectionPdf must not change when the function is
// refactored. Runs with a frozen clock, a mocked Supabase and no network so the output is deterministic.
const chain: Record<string, unknown> = {};
const q = () => chain;
Object.assign(chain, {
  select: q, update: q, eq: q, neq: q, in: q, order: q, limit: q, delete: q, insert: () => Promise.resolve({ error: null }),
  single: () => Promise.resolve({ data: null, error: null }),
  maybeSingle: () => Promise.resolve({ data: null, error: null }),
  then: (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res),
});
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => chain,
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1', email: 'a@b.cl' } } }) },
    storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), remove: () => Promise.resolve({}), createSignedUrl: () => Promise.resolve({ data: null }) }) },
  },
}));

const defects = [
  { id: 'd1', displayId: '1', type: 'crack', severity: 5, blade: 'A', side: 'LE', distanceFromRoot: 12, widthCm: 3, heightCm: 2, description: 'Crack near root', resolved: false, images: [], notes: 'n1', rootCause: 'Fatigue', nextStep: 'Repair' },
  { id: 'd2', displayId: '2', type: 'le_erosion', severity: 3, blade: 'B', side: 'SS', distanceFromRoot: 20, widthCm: 10, heightCm: 4, description: null, resolved: true, images: [] },
  { id: 'd3', displayId: '3', type: 'vortex', severity: 2, blade: 'C', side: 'PS', distanceFromRoot: 31, widthCm: null, heightCm: null, description: 'x', resolved: false, images: [] },
  { id: 'd4', displayId: '4', type: 'crack', severity: 4, blade: 'A', side: 'TE', distanceFromRoot: 5, widthCm: 1, heightCm: 1, description: 'y', resolved: false, images: [] },
];

async function run(mod: { generateInspectionPdf: (p: never) => Promise<void> }, includeDetails: boolean, language: 'en' | 'es') {
  const blobs: Blob[] = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { blobs.push(b); return 'blob:x'; }, revokeObjectURL: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  // jsdom never loads images: fail fast so the code takes its offline/fallback branches deterministically.
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    crossOrigin = '';
    width = 0;
    height = 0;
    set src(_v: string) { queueMicrotask(() => this.onerror?.()); }
  });
  const state: Record<string, unknown> = {};
  await mod.generateInspectionPdf({
    inspectionId: 'i1', defects, turbineName: 'WTG-01', windFarmName: 'Farm', blades: [
      { position: 'A', serialNumber: 'SA', id: 'ba' }, { position: 'B', serialNumber: 'SB', id: 'bb' }, { position: 'C', serialNumber: 'SC', id: 'bc' }],
    bladeLength: 43, inspectionDate: '2026-08-12', windFarmCoords: { lat: -33.4, lon: -70.6 }, windFarmId: 'wf', turbineId: 't1',
    language, includeDetails, resolvedFilter: 'all', selectedCategories: new Set([1, 2, 3, 4, 5]), selectedTypes: new Set(['crack', 'le_erosion', 'vortex']),
    pdfBlobUrl: null,
    setGenerateError: (v: unknown) => { state.error = v; }, setIsGenerating: () => undefined, setLastGeneratedAt: () => undefined,
    setPdfBlobUrl: () => undefined, setPreviousReportPath: () => undefined,
  } as never);
  expect(state.error ?? null).toBeNull();
  expect(blobs.length).toBeGreaterThan(0);
  return new Promise<Uint8Array>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error);
    fr.readAsArrayBuffer(blobs[0]!);
  });
}

describe('generateInspectionPdf golden', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-29T12:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  // Fingerprints of the normalized PDF produced BEFORE the file was split into page modules.
  // If you change the PDF on purpose, update them (the test prints the new value).
  const EXPECTED: Record<string, string> = {
    'true-es': '7bef7125458f9a30245d46d3867c4fcbad7606a57e666f6ff7366e12265eb772',
    'false-en': 'c41904003d76cf9ad40f13228443774042bfd8575df329a5fd23001e3394e20b',
  };
  for (const [includeDetails, language] of [[true, 'es'], [false, 'en']] as const) {
    it(`produces the same PDF as before the refactor (details=${includeDetails}, ${language})`, async () => {
      const cur = await import('./generateInspectionPdf');
      const bytes = await run(cur as never, includeDetails, language);
      // jsPDF writes a random file /ID in the trailer; everything else must be identical.
      const text = new TextDecoder('latin1').decode(bytes).replace(/\/ID \[ <[0-9A-F]+> <[0-9A-F]+> \]/, '/ID [ <X> <X> ]');
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      const hex = Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('');
      if (hex !== EXPECTED[`${includeDetails}-${language}`]) console.log('PDF fingerprint', `${includeDetails}-${language}`, hex);
      expect(hex).toBe(EXPECTED[`${includeDetails}-${language}`]);
    }, 40000);
  }
});
