// Shared CORS helper for all edge functions.
//
// The Supabase Edge Functions gateway does NOT automatically inject CORS
// headers. A browser calling `supabase.functions.invoke(...)` from a
// different origin (Vercel prod, localhost dev) sends a CORS preflight
// OPTIONS request first. If the function does not respond to OPTIONS
// with the right headers, the browser aborts with:
//   "Response to preflight request doesn't pass access control check"
//
// `withCors` wraps a handler so that:
//   - OPTIONS requests short-circuit with a 200 + CORS headers
//   - every other response has the CORS headers merged in
//
// Origin policy (OWASP A01: minimise CORS usage). Set the secret
// ALLOWED_ORIGINS to a comma-separated list, e.g.
//   supabase secrets set ALLOWED_ORIGINS=https://wind-farm-eight.vercel.app,http://localhost:5173
// When unset the legacy wildcard is kept so existing deployments keep working.
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

// Patterns may contain `*` as a wildcard for one or more characters,
// e.g. https://*-dev-ai2.vercel.app or http://localhost:*
function originMatches(pattern: string, origin: string): boolean {
  if (!pattern.includes('*')) return pattern === origin
  const re = new RegExp(
    '^' + pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.+') + '$',
  )
  return re.test(origin)
}

export function buildCorsHeaders(req?: Request): Record<string, string> {
  let origin = '*'
  if (allowedOrigins.length > 0) {
    const reqOrigin = req?.headers.get('Origin') ?? ''
    origin = allowedOrigins.some((pattern) => originMatches(pattern, reqOrigin))
      ? reqOrigin
      : allowedOrigins[0]!
  }
  return {
    'Access-Control-Allow-Origin': origin,
    ...(origin !== '*' ? { Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
  }
}

// Kept for functions that import the static object directly.
export const corsHeaders = buildCorsHeaders()

export function withCors(
  handler: (req: Request) => Promise<Response> | Response,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    const headersForReq = buildCorsHeaders(req)
    if (req.method === 'OPTIONS') {
      return new Response('ok', { status: 200, headers: headersForReq })
    }
    const resp = await handler(req)
    const merged = new Headers(resp.headers)
    for (const [key, value] of Object.entries(headersForReq)) {
      merged.set(key, value)
    }
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers: merged,
    })
  }
}
