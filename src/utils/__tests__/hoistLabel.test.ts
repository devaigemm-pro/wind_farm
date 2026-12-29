import { describe, expect, it } from 'vitest';
import { hoistLabelScore, parseHoistLabel } from '../hoistLabel';

describe('parseHoistLabel', () => {
  it('returns nulls for empty input', () => {
    expect(parseHoistLabel('')).toEqual({ manufacturer: null, model: null, serialNumber: null, year: null });
  });
  it('detects the brand and the year', () => {
    const r = parseHoistLabel('DEMAG Cranes\nBaujahr 2015');
    expect(r.manufacturer).toBe('DEMAG');
    expect(r.year).toBe('2015');
  });
  it('scores by number of fields found', () => {
    expect(hoistLabelScore({ manufacturer: 'A', model: null, serialNumber: '1', year: null })).toBe(2);
  });
});
