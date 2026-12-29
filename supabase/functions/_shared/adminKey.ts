// Key used by edge functions for privileged (RLS-bypassing) access.
// Prefers the new secret key injected by the platform in SUPABASE_SECRET_KEYS
// (JSON dictionary keyed by key name) and falls back to the legacy
// SUPABASE_SERVICE_ROLE_KEY, so it works before and after the legacy keys are deactivated.
export function getAdminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>
      if (keys['default']) return keys['default']
    } catch {
      // fall through to the legacy key
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
}
