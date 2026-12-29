import { describe, expect, it } from 'vitest';
import { safeStorageName } from '../storageKey';

describe('safeStorageName', () => {
  it('replaces spaces and U+202F', () => {
    expect(safeStorageName('Screenshot 2026-12-28 at 2.02.07\u202fPM.png')).toBe('Screenshot_2026-12-28_at_2.02.07_PM.png');
  });
  it('strips accents and keeps extension', () => {
    expect(safeStorageName('Daño ubicación.JPG')).toBe('Dano_ubicacion.JPG');
  });
});
