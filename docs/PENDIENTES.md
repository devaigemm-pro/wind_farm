# Pendientes tras la auditoría de ingeniería (2026-12-29)

Documento de traspaso. Para retomar: leer este archivo y `.kiro/steering/engineering-best-practices.md` (reglas permanentes). Fuentes usadas en la auditoría: React docs (Error Boundaries), TanStack Query (Important Defaults), OWASP Top 10 2021 A01, Supabase Production + Security Checklist.

## Estado actual

**En producción (DB y edge functions):**
- Migraciones `20261229000010_advisor_hardening` y `20261229000011_revoke_anon_execute` (registradas con `supabase migration repair`).
- Secret `ALLOWED_ORIGINS` y las 7 edge functions redesplegadas con CORS por allowlist.
- Advisor de seguridad: 0 ERROR. Restan solo 2 WARN (ver P5 y P6).

**LIBERADO a producción el 2026-12-29 (merge c50c9ed + `vercel --prod`, alias insight.core-tec.cl y wind-farm-eight.vercel.app; verificado: el chunk de Cargas servido contiene `getNextFlightPlanOrder` y el saneado de nombres, y el bundle principal contiene el ErrorBoundary):** tipos regenerados, `select` explícitos, 0 `any`, `ErrorBoundary`, `SharePopover` sobre supabase-js, `RepairWorkflow` y `HoistCertificationWorkflow` divididos, fix de Cargas (orden de `flight_plan_order` + nombre de archivo saneado), CI bloqueante, zod 4.

**Aplicado en producción (P0, 2026-12-29):** `20261229000012_restrict_public_delete_policies` (registrada con `migration repair`). Verificado: anon borra 0 filas; el snapshot RLS por rol no cambió (`docs/rls-baseline.json` vs después: sin diferencias).

## Prioridad 0 — Seguridad (APLICADO)

### P0. Borrado anónimo en `cleaning_photo` y `hoist_cert_photo`
- Hallazgo: las policies `cleaning_photo_delete` y `hoist_photo_delete` son `FOR DELETE TO public USING (true)`. El rol `anon` (la clave publicable que viaja en el front) pudo borrar filas sin iniciar sesión. Se comprobó dentro de una transacción con ROLLBACK; los datos no se tocaron (175 filas en `cleaning_photo`).
- Fix listo: la migración pasa esas policies, y las tres "techs manage ..." de `public`, a `authenticated`. Probado en producción con ROLLBACK: anon borra 0 filas, un admin autenticado sigue pudiendo borrar.
- Para aplicar: `set -a; . ./.env.production.local; set +a; supabase db query --linked -f supabase/migrations/20261229000012_restrict_public_delete_policies.sql`, luego `supabase migration repair --status applied 20261229000012 --linked` y `node scripts/rls-snapshot.mjs /tmp/after.json` para comparar con `docs/rls-baseline.json`.

### P1. APLICADO 2026-12-29: policies de escritura con condición `true` (cualquier usuario autenticado)
- **APLICADO en producción (migración 20261229000020, registrada). Verificado: `rls-write-check` ALL MATCH en 7 roles, lecturas sin cambios, 0 policies de escritura con `true`. Falta solo la prueba manual de la app móvil con un técnico.** Detalle original: `docs/MATRIZ-PERMISOS.md`** y `supabase/migrations/20261229000020_role_based_write_policies.sql`. Para aplicar: `supabase db query --linked -f <migración>`, `supabase migration repair --status applied 20261229000020 --linked`, `node scripts/rls-write-check.mjs` (debe decir ALL MATCH), `node scripts/rls-snapshot.mjs /tmp/after.json` y comparar con `docs/rls-baseline.json`, advisors.
- Listado (tabla/acción): annotation (INSERT/UPDATE/DELETE), annotation_comment (INSERT/DELETE), asset_document (ALL), campaign (ALL), defect (INSERT/UPDATE x2/DELETE), defect_comment (DELETE), defect_import / defect_import_row (INSERT), inspection (UPDATE x2), inspection_photo (ALL + INSERT), quote / quote_item / work_order (INSERT/UPDATE/DELETE), repair, repair_photo, repair_stage, report (DELETE x2, UPDATE).
- Varias se llaman "Supervisors and admins can manage ..." pero la condición es `true`: un técnico puede modificarlas. Contra OWASP A01 (deny by default, least privilege).
- Es decisión de producto: definir qué rol puede qué acción (el helper existente es `get_user_role()` / `user_has_any_role(text[])`). Hay que revisar también la app móvil (`~/Documents/Kiro/wind_farm_drone`) antes de restringir.
- Método seguro: (1) `node scripts/rls-snapshot.mjs` antes; (2) migración que cambie `true` por la condición de rol; (3) probarla en transacción con ROLLBACK simulando cada rol; (4) snapshot después y `diff`; (5) probar los flujos en la app.
- Consecuencia: al restringir, las 50 advertencias de "múltiples policies permisivas" (P4) desaparecen casi solas, porque las policies redundantes se eliminan.

## Prioridad 0b — Secretos (NUEVO, requiere acción tuya)

### S1. RESUELTO 2026-12-29 (claves legacy desactivadas; ver docs/ROTACION-CLAVES.md) — Clave `service_role` de producción commiteada en el repo
- `scripts/generate-thumbnails.mjs` tenía hardcodeada la clave `service_role` del proyecto `esphlzrzwmzeozjmyvqm` (JWT con vencimiento 2099). Esa clave salta toda la RLS. Está en el historial de git (commit `f96f669`) y en `origin/main` de GitHub (`devaigemm-pro/wind_farm`; no pude comprobar si el repo es privado). Reescribir el historial no basta si ya fue visible: hay que ROTAR la clave.
- Hecho: el script ahora lee `SUPABASE_SERVICE_ROLE_KEY` del entorno; CI tiene un escaneo de secretos que falla si aparece un JWT o `sb_secret_` en archivos versionados.
- **Plan verificado y paso a paso: `docs/ROTACION-CLAVES.md`** (el front y la app móvil de producción ya usan la clave publishable; solo las edge functions y tu `.env` dependen de la legacy; código de las funciones listo, falta desplegar y desactivar las legacy).
- Pendiente (tuyo): en el dashboard de Supabase (Settings → API / JWT Keys) rotar la clave. OJO con el impacto: rotar el JWT secret legacy invalida también la clave `anon` que usan el front (variables de Vercel `VITE_SUPABASE_ANON_KEY`) y la app móvil; hay que actualizar ambas y redeplegar. La alternativa es migrar a las nuevas claves `sb_publishable_` / `sb_secret_` y desactivar las legacy. Después actualizar `.env.production.local` y los secrets de las edge functions si las usan.

### S2. Credenciales de desarrollo en el código
- `src/pages/SharedResults.tsx` iniciaba sesión sola con `admin@windfarm.dev` / `Password123!` (ya eliminado del front). Esa cuenta NO existe en producción, así que el login fallaba en silencio. Consecuencia: el enlace compartido (`/shared/...`) no funciona para visitantes sin sesión, porque la RLS de `report` solo permite leer a usuarios autenticados. Diseñarlo bien: edge function o RPC que valide el token y devuelva solo los datos compartidos.
- 19 scripts de `scripts/*.mjs` todavía tienen `admin@windfarm.dev` / `Password123!` (cuenta de desarrollo local, inexistente en producción). Moverlos a variables de entorno o borrar los que ya no se usan.

## Prioridad 2 — Verificación y paso a producción

- **P2a. Probar en el navegador (no verificado):** Cargas (`/inspections/upload`): subir fotos a la misma pala/cara de CI251 (el orden continúa en 21) y con nombre de screenshot de macOS; estado de subida de una campaña (RPC `get_campaign_upload_progress` corregido a `campaign_id_param`); pantallas de reparaciones y certificación de polipastos (archivos divididos); compartir enlace (`SharePopover`).
- **P2b. HECHO (2026-12-29). Llevar el front a producción:** requiere aprobación explícita ("mergea" / "libera"). Flujo del proyecto: rebase sobre `origin/main` → merge `--no-ff` a `main` → push → `vercel --prod --yes` → verificar el chunk `index-*.js` servido.
- **P2c. Migraciones 20261229000001/2 duplicadas:** hay dos migraciones de otra sesión (`report_types_all`, `reports_storage_update_delete`) con versiones que chocan con el historial. Revisar si ya se aplicaron en prod (`supabase migration list --linked`) y registrarlas con `migration repair`.

## Prioridad 3 — Calidad y mantenibilidad

- **P3a. Tests (hoy 26, casi todos de utilidades):** tests de render para los workflows partidos (`pages/repair-workflow/*`, `pages/hoist-workflow/*`), tests de RLS por rol (apoyarse en `scripts/rls-snapshot.mjs`), tests del servicio de subida. Regla: cada bug corregido lleva un test que lo reproduce.
- **P3b. 46 warnings de lint:** 33 `react-hooks/set-state-in-effect`, 6 `exhaustive-deps`, 4 `preserve-manual-memoization`, 2 `refs`, 1 `purity`. Cada uno cambia cuándo corre un efecto: corregir uno por uno probando en pantalla.
- **P3c. Archivos grandes (no divisibles de forma mecánica):** `AnnotateStep` (1927 líneas, un solo componente), componente `ExportPanel` (1746), `repairReportPdf.service` (1908), `repair.service` (1534), `UploadsPage` (1428), `TurbineDetail` (1357), `translations.ts` (1564, partir por dominio). Herramientas: `scripts/split-components.py`, `scripts/prune-unused-imports.py`.
- **P3d. Caché de datos:** `staleTime` global 2 min. Revisar por query si hay datos que requieran más frescura o menos.
- **P3e. Reporte de errores:** elegir proveedor (p. ej. Sentry) y conectarlo en `ErrorBoundary.componentDidCatch` y en los `console.error`.

## Prioridad 4 — Base de datos (rendimiento)

- **P4. (bajó de 50 a 15) policies permisivas múltiples** (advisor de rendimiento): cleaning_photo 12, hoist_cert_photo 12, hoist_cert_item 6, inspection_photo 4, campaign 3, defect 3, repair 2, repair_photo 2, repair_stage 2, y 1 en asset_document, inspection, report y turbine_model_flight_config. Resolver junto con P1, no antes.
- **P5. Protección de contraseñas filtradas:** solo se activa en el dashboard de Auth (plan Pro).
- **P6. 26 funciones `SECURITY DEFINER` ejecutables por `authenticated`:** son RPCs que la app usa a propósito; revisar caso a caso que cada una valide permisos internamente (p. ej. `delete_wind_farm_cascade`, `set_field_campaign_status`).

## Herramientas dejadas en el repo

| Script | Para qué |
|---|---|
| `node scripts/dump-schema.mjs` | Snapshot DDL de producción en `supabase/schema_snapshot.sql` (sin Docker) |
| `node scripts/rls-write-check.mjs [--with-migration X.sql]` | Prueba UPDATE/DELETE por rol dentro de ROLLBACK contra la matriz; con la opción, verifica una migración antes de aplicarla |
| `node scripts/rls-snapshot.mjs [out.json]` | Filas visibles por rol y tabla (solo lectura). Baseline: `docs/rls-baseline.json` |
| `pnpm types:gen` | Regenera `src/types/supabase.ts` desde producción |
| `python3 scripts/explicit-select.py` | Convierte `select('*')` a columnas explícitas |
| `python3 scripts/split-components.py` / `prune-unused-imports.py` | Partir componentes grandes y limpiar imports |

Todos los scripts de Supabase requieren `set -a; . ./.env.production.local; set +a` en el mismo comando.

## Orden recomendado para la próxima sesión
1. P2a (probar en navegador) y P2b (producción) si todo está bien.
2. P1 con el método seguro, decidiendo primero la matriz rol-acción con el usuario.
3. P3a (tests de render) antes de tocar P3c.

## Notas del deploy (2026-12-29)
- Primer `vercel --prod` falló: `packageManager: pnpm@11.13.0` es una versión rota para Vercel ("broken release"). Se fijó `pnpm@11.29.1`. No hubo caída: el deploy fallido no reemplaza producción.
- Dominios de producción: `insight.core-tec.cl`, `wind-farm-eight.vercel.app`, `wind-farm-dev-ai2.vercel.app`. El secret `ALLOWED_ORIGINS` de las edge functions debe incluirlos (CORS). Al crear un dominio nuevo hay que agregarlo con `supabase secrets set ALLOWED_ORIGINS=...` (lista completa, separada por comas, admite `*`).
- Pendiente de verificar a mano: la app móvil con un técnico (tras la migración de policies), y Cargas / reportes en `insight.core-tec.cl` (este entorno no resuelve ese dominio).

## Actualización (continuación)
- S2 resuelto: los scripts de `scripts/` ya no tienen contraseñas; usan `DEV_ADMIN_EMAIL` / `DEV_ADMIN_PASSWORD` del entorno (solo para una base local de desarrollo).
- P2c resuelto: las migraciones `20261229000001_report_types_all` y `20261229000002_reports_storage_update_delete` ya estaban aplicadas en producción (constraint y policies de storage verificadas); se registraron con `migration repair`.
- Sigue pendiente S1 (rotar la clave `service_role`, acción del usuario).

## S3. APLICADO 2026-12-29 — Las RPC de dashboard saltan el control de acceso por parque
- Hallazgo: `get_wind_farms_dashboard`, `get_wind_farm_detail`, `get_wind_farm_subassets` y `get_defects_dashboard` son `SECURITY DEFINER` sin ninguna comprobación. Un usuario asignado a un solo parque recibe los datos de todos. Medido en producción con usuarios reales (filas por RLS vs por RPC): analyst_sr 1 parque vs 7 y 1 defecto vs 149; inspector 3 vs 7; supervisor 1 vs 7 y 101 vs 149. Admin ve 7 en ambos.
- APLICADO en producción (migración 20261229000030, registrada; verificado RPC == RLS en admin, analyst_sr, inspector y supervisor; lecturas por rol sin cambios respecto a la línea base). Fix: `supabase/migrations/20261229000030_dashboard_rpcs_security_invoker.sql` (las 4 funciones pasan a `SECURITY INVOKER`). Tras el cambio, RPC == RLS en los 4 roles probados; admin no cambia.
- Efecto visible a decidir: los dashboards de inspector, supervisor y analista pasarán a mostrar solo los parques que tienen asignados (hoy ven los 7). Es el comportamiento que la RLS ya impone en el resto de pantallas; hay que confirmar que es lo deseado antes de aplicar.
- Para aplicar: `supabase db query --linked -f <migración>`, `supabase migration repair --status applied 20261229000030 --linked`, repetir la comparación, y revisar el dashboard con un usuario no admin.

## S4. APLICADO 2026-12-29 — RPC `SECURITY DEFINER` sin chequeo de rol
Ejecutables por cualquier usuario autenticado (incluido `client`) sin validar rol: `toggle_defect_resolved`, `recompute_campaign_defect_numbers`, `recompute_repair_campaign_status` (escriben), y de lectura `get_campaign_photo_stats`, `get_campaign_upload_progress`, `get_repair_photos_by_stage`, `get_repairs_for_quote`, `get_cleaning/hoist/repair_photo_uploaders`. Las de escritura deberían validar `user_has_any_role` (STAFF) dentro de la función; las de lectura deberían pasar a `INVOKER` si no necesitan leer `storage.objects` (los `*_uploaders` sí lo necesitan: dejarlos definer pero validando rol). Cada cambio se prueba con `scripts/rls-write-check.mjs` y comparando filas por rol.

### Estado de S4 (migración 20261229000031, aplicada y registrada)
- `toggle_defect_resolved` y `recompute_campaign_defect_numbers` validan rol STAFF dentro de la función (42501 si no; `client` denegado, technician y analyst_ss permitidos). El cuerpo original de `recompute_campaign_defect_numbers` quedó como `_recompute_campaign_defect_numbers_impl`, sin acceso para clientes.
- `recompute_repair_campaign_status` y `get_campaign_photo_stats` ya no son ejecutables por usuarios (solo el trigger / service_role).
- `get_campaign_upload_progress`, `get_repair_photos_by_stage` y `get_repairs_for_quote` pasaron a `SECURITY INVOKER`: ahora respetan el acceso por parque (p. ej. un técnico con 1 parque ve el progreso solo de sus campañas; antes veía el de todas).
- Probado con ROLLBACK y comparando contra la línea base; `rls-write-check` sigue en ALL MATCH. Advisor de seguridad: 17 avisos de funciones definer ejecutables por authenticated (antes 26).
- Residual: `get_*_photo_uploaders` siguen definer (leen `storage.objects`) y las puede ejecutar cualquier usuario autenticado; devuelven solo nombres de quien subió una foto. Prioridad baja.
- Pendiente de comprobar a mano: pantallas de progreso de campaña y el flujo de reparaciones con un usuario técnico (la app móvil también usa `get_campaign_upload_progress`).

## Decisión sobre los 46 avisos de lint (revisados)
- 33 `react-hooks/set-state-in-effect`: todos son efectos legítimos que copian a un estado local datos del servidor o reinician estado al cambiar una prop (precarga de formularios y modales, auto-selección del primer parque, sincronizar `step` con la URL). Son avisos de la regla del React Compiler, no defectos. Reescribirlos sin poder probar cada pantalla arriesga regresiones, así que se dejan como avisos. Si se quiere eliminarlos: patrón "ajustar estado durante el render" o `key` en el componente, pantalla por pantalla.
- 6 `exhaustive-deps`, 4 `preserve-manual-memoization`, 2 `refs`, 1 `purity` (`Date.now()` en un manejador): revisar junto con cada pantalla cuando se toque.
- Cobertura: 41 tests (utilidades puras, esquemas zod, subida de fotos, ErrorBoundary, PhotoCard, badges, carga de módulos). `byReportOrder` estaba duplicado en `repair-workflow/helpers.ts`; ahora reexporta `utils/reportOrder`.
