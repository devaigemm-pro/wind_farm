# Rotación de la clave `service_role` filtrada (S1) — CLAVES LEGACY DESACTIVADAS el 2026-12-29

Fuente: guía oficial de Supabase "Rotate a leaked API key" y "API keys" (supabase.com/docs/guides/security/rotate-leaked-api-keys). Esta guía NO ejecuta nada por sí sola; los pasos 3 y 4 son los que cierran el riesgo y los hace una persona.

## Qué se filtró
La clave legacy `service_role` (JWT que vence en 2099) del proyecto `esphlzrzwmzeozjmyvqm`, estaba en `scripts/generate-thumbnails.mjs` (historial de git, commit `f96f669`, y `origin/main` de GitHub). Ya se quitó del código y CI escanea secretos. La clave sigue siendo válida hasta que se desactiven las claves legacy.

## Estado verificado (2026-12-29)
| Componente | Clave que usa hoy | Depende de la legacy |
|---|---|---|
| Front web en producción (bundle de `wind-farm-eight.vercel.app`) | `sb_publishable_...` | No (el bundle no contiene ningún JWT `eyJ...`) |
| App móvil Android, build de producción (`app/build.gradle.kts`) | `sb_publishable_...` | No |
| Edge functions (6 de 7: admin-users, approve-inspection, complete-inspection, dashboard-aggregate, generate-consolidated-report, generate-report) | `SUPABASE_SERVICE_ROLE_KEY` (legacy, la inyecta la plataforma) | SÍ, hasta aplicar el paso 1 |
| `.env.production.local` (tu equipo) | `SUPABASE_SERVICE_ROLE_KEY` legacy; `VITE_SUPABASE_ANON_KEY` ya es `sb_publishable_` | Sí, la service role |
| `.env.local` (entorno local) | anon y service role legacy, de la base local de Docker | No aplica: son claves del stack local, sin relación con producción |
| Scripts de `scripts/*.mjs` | Leen `SUPABASE_SERVICE_ROLE_KEY` del entorno | Sí, a través del `.env` |
Ya existen en el proyecto una clave publishable y una secret, ambas llamadas `default`. Las legacy (`anon`, `service_role`) siguen habilitadas (`enabled: true`).

## Plan (orden obligatorio)

### Paso 1. Edge functions con la clave nueva (DESPLEGADO el 2026-12-29; falta la prueba con un usuario real)
- Hallazgo importante: las funciones también construían un cliente con `SUPABASE_ANON_KEY` (legacy) para verificar el JWT del usuario (`auth.getUser()`). Al desactivar las legacy, todas habrían respondido 401. Ahora usan `getPublicKey()` (publishable `default`, con respaldo a la legacy).
- `supabase/functions/_shared/adminKey.ts` lee la secret key de `SUPABASE_SECRET_KEYS` (clave `default`) y cae a la legacy si no existe. Las 6 funciones usan `getAdminKey()`.
- Desplegado (las 7 funciones, incluida `ocr-coating-method`). Para repetirlo: `set -a; . ./.env.production.local; set +a; for f in admin-users approve-inspection complete-inspection dashboard-aggregate generate-consolidated-report generate-report; do supabase functions deploy $f --use-api; done`
- Comprobado sin sesión: las 7 responden (CORS correcto; 401 con token inválido). NO comprobado: el camino feliz con un usuario autenticado (no usé ninguna cuenta real).
- Verificar con un usuario real en producción: crear/editar un usuario (admin-users), generar un reporte (generate-report) y abrir el dashboard (dashboard-aggregate). Mientras la legacy siga activa, ambas claves funcionan, así que el cambio es reversible.

### Paso 2. Tu equipo y scripts
- Reemplazar en `.env.production.local` `SUPABASE_SERVICE_ROLE_KEY` por la secret key (`sb_secret_...`): Dashboard > Settings > API Keys > secret `default` > copiar. No pegarla en chats ni en el repo.
- Cualquier otro lugar donde tengas la service role (CI, n8n, scripts de otros equipos, otras máquinas): reemplazar igual.

### Paso 3. Desactivar las claves legacy (cierra la filtración)
Solo cuando 1 y 2 estén verificados. Es la acción que invalida la clave filtrada.
- Dashboard > Settings > API Keys > desactivar claves legacy, o:
  `curl --fail -X PUT "https://api.supabase.com/v1/projects/esphlzrzwmzeozjmyvqm/api-keys/legacy?enabled=false" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"`
- Confirmar `"enabled": false`.
- Si algo falla, migrar el componente a la clave nueva. NO reactivar las legacy: reactivaría la clave filtrada.
- Efecto en los usuarios: ninguno esperado, porque el front y la app móvil de producción ya usan la publishable. Las sesiones de usuario no dependen de la clave anon.
- Riesgo a vigilar: versiones antiguas instaladas de la app móvil o iOS que aún tengan la anon legacy. El `build.gradle.kts` de producción ya usa `sb_publishable_`; revisar la app iOS (`wind_farm_drone/ios`) antes de este paso.

### Paso 4. Revocar el secreto JWT legacy
Las claves legacy son JWT firmados con ese secreto; mientras exista, algo que aún confíe en él podría aceptar la clave filtrada. Seguir "JWT signing keys > Getting started" de la documentación de Supabase para pasar a claves de firma y revocar el secreto legacy. Esto puede cerrar las sesiones activas de los usuarios (tendrán que volver a iniciar sesión); hacerlo fuera de horario.

## Checklist de cierre
- [x] Paso 1 desplegado (falta solo la prueba con un usuario real autenticado)
- [x] `.env.production.local` con la secret key (verificado 2026-12-29: `sb_secret_`, REST devuelve las 17 filas de `profiles`, 401 desde un User-Agent de navegador, ignorado por git). Pendiente: otros equipos/CI/n8n si usan la service role
- [ ] App iOS revisada
- [x] Legacy desactivadas (`enabled: false`)
- [ ] Secreto JWT legacy revocado
- [ ] `supabase secrets list` ya no es necesario conservar `SUPABASE_SERVICE_ROLE_KEY` (la plataforma lo gestiona)

## Endurecimiento de `ocr-coating-method` (2026-12-29)
Antes solo exigía que existiera una cabecera `Authorization` (cualquier texto) y descargaba cualquier `imageUrl`: cualquiera con la clave pública podía usar el servidor para OCR gratis y pedirle que accediera a URLs internas (SSRF). Ahora valida la sesión del usuario con `auth.getUser()` y solo acepta URLs `https` del Storage de este proyecto. Ninguna pantalla del front la llama hoy (el OCR se hace en el navegador), así que no hay impacto visible.

## Resultado (2026-12-29, 15:54 UTC)
- Las claves legacy se desactivaron (`GET /api-keys/legacy` -> `{"enabled":false}`).
- Verificado: la clave `service_role` filtrada recibe HTTP 401 "Legacy API keys are disabled" en REST y en Storage, tanto como `apikey` como en `Authorization: Bearer` junto a la publishable.
- Verificado después: la publishable sigue funcionando (REST 200, Auth 200, sitio 200) y las edge functions responden con sus 401 normales.
- Efecto en tu equipo: cualquier script que lea `SUPABASE_SERVICE_ROLE_KEY` del `.env.production.local` falla hasta que pongas ahí la secret key (`sb_secret_...`). La CLI de Supabase y `supabase db query` no se ven afectadas (usan `SUPABASE_ACCESS_TOKEN`).
- Pendiente opcional (defensa en profundidad): paso 4, revocar el secreto JWT legacy (puede cerrar sesiones de usuarios; hacerlo fuera de horario). Con las legacy desactivadas la clave filtrada ya no sirve en REST ni en Storage.
- Pendiente: prueba funcional con un usuario real (crear usuario, generar reporte, dashboard) ahora que las legacy están desactivadas.
