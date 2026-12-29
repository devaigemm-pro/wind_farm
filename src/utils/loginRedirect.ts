/**
 * Where to send the user after a successful login. AuthGuard stores the
 * blocked LOCATION OBJECT in `state.from` (not a string), and redirecting to
 * "/" made the index <Navigate> race with the login navigation, leaving a blank
 * page. Normalize to a path and never return "/" or "/login".
 */
export function loginRedirectTarget(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  let path = '';
  if (typeof from === 'string') {
    path = from;
  } else if (from && typeof from === 'object' && 'pathname' in from) {
    const loc = from as { pathname?: string; search?: string; hash?: string };
    path = `${loc.pathname ?? ''}${loc.search ?? ''}${loc.hash ?? ''}`;
  }
  if (!path.startsWith('/') || path === '/' || path.startsWith('/login')) return '/dashboard';
  return path;
}
