import { describe, expect, it } from 'vitest';
import { chunkArray, fetchInChunks } from '../chunk';
import { mapSupabaseError } from '../error-mapper';
import { fullName } from '../fullName';
import { byReportOrder } from '../reportOrder';
import { parseCoatingMethod } from '../coatingMethod';

describe('chunkArray / fetchInChunks', () => {
  it('splits into chunks of at most size', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([1, 2], 0)).toEqual([[1, 2]]);
    expect(chunkArray([], 3)).toEqual([]);
  });
  it('fetchInChunks batches and flattens in order', async () => {
    const calls: string[][] = [];
    const out = await fetchInChunks(['a', 'b', 'c'], 2, async (c) => { calls.push(c); return c.map((x) => x.toUpperCase()); });
    expect(calls).toEqual([['a', 'b'], ['c']]);
    expect(out).toEqual(['A', 'B', 'C']);
    expect(await fetchInChunks([], 2, async () => ['x'])).toEqual([]);
  });
});

describe('mapSupabaseError', () => {
  it('maps known Postgres/PostgREST codes', () => {
    expect(mapSupabaseError({ code: '23505' }).code).toBe('CONFLICT');
    expect(mapSupabaseError({ code: '23503' }).code).toBe('CONSTRAINT_VIOLATION');
    expect(mapSupabaseError({ code: '42501' }).code).toBe('FORBIDDEN');
    expect(mapSupabaseError({ code: 'PGRST116' }).code).toBe('NOT_FOUND');
  });
  it('falls back to INTERNAL_ERROR with the original message', () => {
    expect(mapSupabaseError({ code: 'XX', message: 'boom' })).toEqual({ code: 'INTERNAL_ERROR', message: 'boom' });
  });
});

describe('fullName', () => {
  it('joins name and last name without trailing space', () => {
    expect(fullName({ name: 'Ana', last_name: 'Perez' })).toBe('Ana Perez');
    expect(fullName({ name: 'Ana', last_name: null })).toBe('Ana');
    expect(fullName({})).toBe('');
  });
});

describe('byReportOrder', () => {
  const p = (reportOrder: number | null, captureOrder: number) => ({ reportOrder, captureOrder });
  it('puts manually ordered photos first, then by capture order', () => {
    const sorted = [p(null, 1), p(2, 9), p(1, 8), p(null, 0)].sort(byReportOrder);
    expect(sorted).toEqual([p(1, 8), p(2, 9), p(null, 0), p(null, 1)]);
  });
});

describe('parseCoatingMethod', () => {
  it('reads the value after the first colon, tolerant to case and spacing', () => {
    expect(parseCoatingMethod('x\nCOATING  method: RAL 7035-2009\ny')).toBe('RAL 7035-2009');
    expect(parseCoatingMethod('coating method：  ABC ')).toBe('ABC');
  });
  it('returns null when missing or empty', () => {
    expect(parseCoatingMethod(null)).toBeNull();
    expect(parseCoatingMethod('nothing here')).toBeNull();
    expect(parseCoatingMethod('Coating Method:   ')).toBeNull();
  });
});
