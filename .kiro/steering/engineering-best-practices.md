---
inclusion: always
---

# Buenas prácticas de ingeniería (obligatorias al desarrollar)

Salen de la auditoría del 2026-12-29, contrastada con React docs, TanStack Query docs, OWASP Top 10 (A01) y Supabase Production/Security Checklist. Aplican a TODO cambio nuevo, no solo a refactors.

## Antes de dar algo por listo (gate)
1. `npx tsc -b` sin errores.
2. `npx eslint src --quiet` sin errores. No introducir warnings nuevos (`no-unused-vars`, `exhaustive-deps`, `set-state-in-effect`).
3. `npx vitest run` verde. Todo código nuevo con lógica (utils, services, validaciones, mappers) lleva test; todo bug corregido lleva un test que lo reproduce.
4. `pnpm run build`.
5. Si se tocó `package.json`: `pnpm audit --prod --audit-level=high` debe quedar limpio (CI lo bloquea). Dependencias transitivas vulnerables se fijan con `overrides` en `pnpm-workspace.yaml`.

## Seguridad (OWASP A01, Supabase)
- Deny by default: toda tabla nueva en `public` nace con `enable row level security` y policies explícitas. Nunca depender solo del front para autorizar.
- En policies usar `(select auth.uid())`, no `auth.uid()` directo (initplan, rendimiento).
- Funciones `SECURITY DEFINER` y de trigger: `set search_path = public, pg_temp` y `revoke execute ... from public, anon`; dar `grant` solo a `authenticated`/`service_role`. Vistas: `security_invoker = true`.
- RPC/funciones `SECURITY DEFINER` NO respetan la RLS: si devuelven o escriben datos, validar el rol dentro (`auth.uid() is not null and not user_has_any_role(...)` → 42501) o usar `SECURITY INVOKER`. Probar comparando filas RPC vs RLS por rol (así se encontró una fuga de parques).
- Nunca hardcodear ids de usuario, tokens ni fallbacks "de prueba". Si no hay sesión, fallar con error.
- No leer tokens de `localStorage` a mano: usar el cliente `supabase` de `@/lib/supabase`.
- Edge functions: CORS por allowlist (`ALLOWED_ORIGINS`, secret de Supabase), nunca `*` en prod; validar el JWT dentro de la función.
- NUNCA pegar claves en scripts ni código (ni `service_role`, ni contraseñas de prueba): `process.env.*`. CI escanea JWT/`sb_secret_` en archivos versionados y falla. Si una clave llegó a git, rotarla (reescribir historial no basta).
- Secretos solo en `.env*.local` / secrets; nada de backups, PDFs o `.bak` versionados (ver `.gitignore`).
- Tras cambiar DB en prod: ejecutar `supabase db advisors --linked --type security` y `--type performance` (con `set -a; . ./.env.production.local; set +a`) y dejar 0 ERROR. Probar la migración antes (PGlite en /tmp) y simular roles reales con `set_config('request.jwt.claims', ...)`.
- Versión de migración ÚNICA: antes de crear una, `ls supabase/migrations | tail` (hay sesiones paralelas que reutilizan timestamps). Si se aplica con `supabase db query`, registrarla con `supabase migration repair --status applied <versión> --linked`.
- Cambios de esquema = archivo en `supabase/migrations/` con timestamp, idempotente. Tras cambios regenerar `node scripts/dump-schema.mjs` (snapshot de referencia).

## Frontend (React)
- Todo árbol de pantallas va bajo `ErrorBoundary` (`@/components/ErrorBoundary`); no dejar que un render fallido deje la pantalla en blanco.
- Errores de red no se tragan: nada de `catch {}` vacío ni `return []` silencioso sin log; usar el hook de reporte (`ErrorBoundary.componentDidCatch` es el punto de enganche).
- Datos del servidor con TanStack Query (`useQuery`/`useMutation`), no `useEffect + fetch`. Invalidar la query tras cada mutación. Defaults actuales: `staleTime` 2 min, `refetchOnReconnect` true.
- Componentes/archivos: objetivo ≤ 600 líneas. Constantes de estilo en `*.styles.ts`, helpers puros en módulos aparte, subcomponentes en su archivo. Un archivo `.tsx` solo exporta componentes (regla `react-refresh/only-export-components`).
- Para partir un componente grande: `scripts/split-components.py <archivo> <config.json>` (agrupa declaraciones en archivos) y `scripts/prune-unused-imports.py <archivos>`; validar con tsc + eslint + tests. Estado compartido mutable de módulo (`let`) se pasa a un objeto `dragState` exportado.
- Hooks de React Router (`useLocation`, `useParams`), nunca `window.location` dentro de componentes.
- Cargar librerías pesadas (`exceljs`, `jspdf`, `tesseract.js`, `ol`) con `import()` dinámico.
- PROHIBIDO `supabase as any` (era un parche de tipos viejos). Usar el cliente tipado. Tras cada migración que cambie el esquema: `set -a; . ./.env.production.local; set +a; pnpm types:gen` y corregir lo que rompa (así se detectó un RPC con parámetro mal nombrado). Para payloads dinámicos usar `TablesInsert<'x'>` / `TablesUpdate<'x'>`; para tablas dinámicas `keyof Database['public']['Tables']`.
- Evitar `any`; si es inevitable, `unknown` + estrechamiento. Validar entradas con zod 4 en `src/utils/validation.ts` (el UUID de zod 4 es estricto).
- Nada de `console.log` en código de producción (solo `console.error` en errores reales).

## Entorno local
- Antes de un build local, quitar las `VITE_*` heredadas de la shell (apuntan a prod): ver `docs/ENVIRONMENTS.md`. Verificar en `dist/` a qué Supabase apunta antes de probar.

## Datos y consultas
- Seleccionar columnas explícitas en queries nuevas (nunca `select('*')`); `scripts/explicit-select.py` convierte los existentes con las columnas reales de la BD.
- Verificar el origen de un dato mostrado (DB vs constante del front) antes de editar.
- Lo que se muestra al usuario se calcula desde el mismo origen que la UI (reportes = misma fuente que la pantalla).

## CI / repo
- CI (`.github/workflows/ci.yml`) es bloqueante: lint, tsc, tests, build y `pnpm audit --prod`. No volver a poner `continue-on-error` ni `|| true`.
- `packageManager` fijado en `package.json` (hoy `pnpm@11.29.1`; la 11.13.0 está rota en Vercel). Antes de cambiarlo, comprobar con `vercel --prod` o `npm view pnpm versions`. No cambiar la versión de pnpm en workflows.
- Dominios de producción (`insight.core-tec.cl`, `wind-farm-eight.vercel.app`, `wind-farm-dev-ai2.vercel.app`): cualquier dominio nuevo debe agregarse al secret `ALLOWED_ORIGINS` de Supabase, o las edge functions dejan de responder al navegador. Tras un deploy, probar OPTIONS contra una edge function con cada Origin.
- Prod (deploy, migraciones en prod, secrets) solo con aprobación explícita del usuario, como indica `implementation-checklist.md`.

## Pendientes
- El backlog vivo de la auditoría está en `docs/PENDIENTES.md`. Al cerrar o descubrir un pendiente, actualizarlo ahí.
