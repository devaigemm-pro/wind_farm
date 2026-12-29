import { describe, expect, it } from 'vitest';
import { BLADE_LETTERS, isUuid } from '../defectNumbering';

describe('defectNumbering', () => {
  it('maps blade numbers to letters', () => {
    expect(BLADE_LETTERS[1]).toBe('A');
    expect(BLADE_LETTERS[3]).toBe('C');
  });
  it('isUuid accepts 36-char uuids only', () => {
    expect(isUuid('a1b2c3d4-0003-4000-8000-000000000003')).toBe(true);
    expect(isUuid('A1')).toBe(false);
    expect(isUuid('a1b2c3d4-0003-4000-8000-00000000000')).toBe(false);
  });
});
