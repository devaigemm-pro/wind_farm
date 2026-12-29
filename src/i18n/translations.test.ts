import { describe, expect, it } from 'vitest';
import { translations } from './translations';

describe('translations (split by domain)', () => {
  it('keeps every key with both languages and no empty values', () => {
    const keys = Object.keys(translations);
    expect(keys.length).toBeGreaterThanOrEqual(1242);
    for (const k of keys) {
      const e = translations[k]!;
      expect(typeof e.en, k).toBe('string');
      expect(typeof e.es, k).toBe('string');
      expect(e.en.length, k).toBeGreaterThan(0);
      expect(e.es.length, k).toBeGreaterThan(0);
    }
  });
  it('still resolves known keys used across screens', () => {
    for (const k of ['sidebar.overview', 'uploads.uploadPhotosFailed', 'hoist.pass', 'deleteFarm.adminOnly']) {
      expect(translations[k], k).toBeDefined();
    }
  });
});
