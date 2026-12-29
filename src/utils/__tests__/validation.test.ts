import { describe, expect, it } from 'vitest';
import {
  defectSchema,
  loginSchema,
  turbineSchema,
  validatePassword,
  validateRut,
} from '../validation';

const UUID = 'a1b2c3d4-0003-4000-8000-000000000003';

describe('zod schemas (zod 4)', () => {
  it('loginSchema rejects bad email and empty password', () => {
    expect(loginSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.cl', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.cl', password: 'x' }).success).toBe(true);
  });

  it('defectSchema validates severity range and uuid', () => {
    const base = { inspection_id: UUID, type: 'crack', severity: 3, distance_from_root: 10 };
    expect(defectSchema.safeParse(base).success).toBe(true);
    expect(defectSchema.safeParse({ ...base, severity: 6 }).success).toBe(false);
    expect(defectSchema.safeParse({ ...base, distance_from_root: -1 }).success).toBe(false);
    expect(defectSchema.safeParse({ ...base, inspection_id: 'x' }).success).toBe(false);
  });

  it('turbineSchema requires a wind farm uuid and a name', () => {
    expect(turbineSchema.safeParse({ wind_farm_id: UUID, name: 'T01' }).success).toBe(true);
    expect(turbineSchema.safeParse({ wind_farm_id: UUID, name: '' }).success).toBe(false);
  });
});

describe('validateRut / validatePassword', () => {
  it('accepts a valid RUT with and without format', () => {
    expect(validateRut('12.345.678-5')).toBe(true);
    expect(validateRut('123456785')).toBe(true);
  });
  it('rejects a wrong verifier and garbage', () => {
    expect(validateRut('12.345.678-9')).toBe(false);
    expect(validateRut('')).toBe(false);
    expect(validateRut('abc')).toBe(false);
  });
  it('enforces medium password strength', () => {
    expect(validatePassword('Abcdef12')).toBe(true);
    expect(validatePassword('abcdef12')).toBe(false);
    expect(validatePassword('Abc12')).toBe(false);
  });
});
