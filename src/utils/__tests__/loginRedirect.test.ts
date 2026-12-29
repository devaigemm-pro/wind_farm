import { describe, expect, it } from 'vitest';
import { loginRedirectTarget } from '../loginRedirect';

describe('loginRedirectTarget', () => {
  it('uses the blocked location object stored by AuthGuard', () => {
    expect(loginRedirectTarget({ from: { pathname: '/repairs/x', search: '?a=1', hash: '' } })).toBe('/repairs/x?a=1');
  });
  it('never redirects to the index route or back to login', () => {
    expect(loginRedirectTarget({ from: { pathname: '/' } })).toBe('/dashboard');
    expect(loginRedirectTarget({ from: '/login' })).toBe('/dashboard');
    expect(loginRedirectTarget(null)).toBe('/dashboard');
    expect(loginRedirectTarget({ from: 'https://evil.example' })).toBe('/dashboard');
  });
  it('accepts a string path', () => {
    expect(loginRedirectTarget({ from: '/assets-wind' })).toBe('/assets-wind');
  });
});
