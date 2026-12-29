# Pendientes de la auditoría de ingeniería (actualizado 2026-12-29, consolidado)

**Resumen rápido (2026-12-29, producción en `d19e61b`):** todo lo que el agente podía hacer está hecho y en producción. Quedan solo acciones del usuario (sección "requiere acción tuya"): pasada corta en prod con un usuario real, app móvil con un técnico, entregar la `sb_secret_` a otros sistemas, decidir el enlace compartido, y opcionales (revocar JWT legacy, contraseñas filtradas, proveedor de errores).

Documento de traspaso. Reglas permanentes: `.kiro/steering/engineering-best-practices.md`. Detalle de lo resuelto: `docs/MATRIZ-PERMISOS.md`, `docs/ROTACION-CLAVES.md`. Fuentes de la auditoría: React docs (Error Boundaries), TanStack Query (Important Defaults), OWASP Top 10 2021 A01, Supabase Production/Security Checklist y guía de rotación de claves.

## Resuelto y verificado (no requiere acción)
| Tema | Estado |
|---|---|
| Borrado anónimo en `cleaning_photo` / `hoist_cert_photo` (P0) | Migración 000012 aplicada; anon borra 0 filas |
| 35 policies de escritura con `true` (P1) | Migración 000020 aplicada; `rls-write-check` ALL MATCH en 7 roles; lecturas por rol sin cambios |
| RPC de dashboard saltaban el acceso por parque (S3) | Migración 000030 aplicada; RPC == RLS en los roles probados |
| RPC definer sin chequeo de rol (S4) | Migración 000031 aplicada (guardas, invoker, revokes) |
| Clave `service_role` filtrada (S1) | Claves legacy desactivadas; la filtrada recibe 401 en REST y Storage; `.env.production.local` con `sb_secret_` |
| Credenciales de dev en front y scripts (S2) | Eliminadas; los scripts leen `DEV_ADMIN_EMAIL` / `DEV_ADMIN_PASSWORD` |
| `ocr-coating-method` sin auth real + SSRF | Valida sesión y solo acepta URLs del Storage del proyecto; desplegada |
| Edge functions dependían de las claves legacy | Usan `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` con respaldo; las 7 desplegadas |
| CORS de edge functions | Allowlist `ALLOWED_ORIGINS` (insight.core-tec.cl, wind-farm-eight, wind-farm-dev-ai2, previews, localhost) |
| Migraciones paralelas 000001/000002 | Aplicadas en prod y registradas |
| Front: tipos regenerados, 0 `any`, `select` explícitos, `ErrorBoundary`, archivos divididos, fixes de Cargas | Desplegado el 2026-12-29 |
| Advisor de seguridad | 0 ERROR; quedan 17 avisos de funciones definer ejecutables por authenticated (RPC de uso legítimo) y 1 de contraseñas filtradas |

## Pendiente: requiere acción tuya
1. **Prueba funcional: HECHA en local el 2026-12-29** (Supabase en Docker con datos clonados de prod, las 10 migraciones de hoy aplicadas, edge functions servidas localmente, build apuntando a `127.0.0.1:54331`). Resultado:
   - Dashboard (admin): carga KPIs y gráficos.
   - Reparaciones: abre campaña, pala y defecto; genera el informe (PDF descargado y guardado en el bucket `reports`).
   - Polipastos: abre la certificación; editar el TAG se guarda en `hoist_details`; los pasos y sus fotos se muestran. "Generar informe" queda deshabilitado porque la campaña de prueba no está completa (mismo comportamiento que antes).
   - Cargas: el combo de palas se llena (RPC con `campaign_id_param`); subir una imagen con nombre de screenshot de macOS (U+202F) en Pala 1 / Leading Edge de CI251 la guarda con orden 21 y ruta `21_Screenshot_2026-12-28_at_2.02.07_PM.png`.
   - PDF de inspección (Exportar > Generate PDF): 53 páginas, 8 MB, portada correcta, registrado en `report`.
   - Usuarios: crear un usuario (edge function `admin-users`) con rol technician y un parque funciona.
   - Como técnico (usuario nuevo con 1 parque): ve solo su parque; abre reparaciones y Cargas; seleccionar una foto de reparación para el informe se guarda.
   - Falta solo una pasada corta en producción (`insight.core-tec.cl`) con un usuario real, porque producción usa las claves nuevas y la local no: (a) cerrar sesión, entrar por la raíz `/` e iniciar sesión (debe llegar al dashboard, fix `d19e61b`); (b) crear un usuario; (c) generar un informe; (d) anotar en el paso 2.
2. **App móvil con un técnico** (usuario solo `technician`): subir fotos, mover etapas, borrar una foto, ver el progreso de una campaña de su parque. Desde las migraciones 000020/000031 el progreso y las lecturas respetan el acceso por parque.
3. **Otros sistemas con la service role legacy** (CI, n8n, otros equipos): ya no funcionan; hay que darles la `sb_secret_`.
4. **Enlace compartido `/shared/...` para visitantes sin sesión**: no funciona (la RLS de `report` solo deja leer a autenticados; el login automático con credenciales embebidas era un parche y se eliminó). Decidir: construir una edge function/RPC que valide el token y entregue solo lo compartido, o quitar el botón de compartir.
5. **Opcional, defensa en profundidad:** revocar el secreto JWT legacy (paso 4 de `docs/ROTACION-CLAVES.md`). Puede cerrar sesiones de usuarios; hacerlo fuera de horario.
6. **Protección de contraseñas filtradas** (advisor): solo se activa en el dashboard de Auth y requiere plan Pro.
7. **Reporte de errores:** elegir proveedor (p. ej. Sentry) y conectarlo en `ErrorBoundary.componentDidCatch` y los `console.error`.

## Pendiente: puedo hacerlo yo
1. **(HECHO 2026-12-29, 3 liberaciones: `54d0588`, `b1ce24b` (AnnotateStep) y `d19e61b` (fix de login en blanco, caché de fotos, consultas por lotes)) Rama en `main` y front en producción:** merge `54d0588` + `vercel --prod` (alias insight.core-tec.cl). Verificado en el bundle servido: sin credenciales embebidas (`Password123`/`admin@windfarm.dev` = 0), clave publishable (0 JWT legacy), ErrorBoundary, traducciones partidas, fixes de Cargas; REST 200 y CORS correcto.
2. **15 avisos de policies permisivas múltiples** (advisor de rendimiento): revisados; son sobre todo capas intencionales (p. ej. "Inspectors can create defects in their in-progress inspections" junto a `defect_staff_insert`), y quitarlas podría recortar accesos a usuarios que no tienen un rol interno (propietarios de campañas). Solo un subconjunto es redundante sin riesgo (6 avisos: las policies `ALL` de `cleaning_photo`, `hoist_cert_item`, `hoist_cert_photo`, `repair_photo`, `turbine_model_flight_config` solapadas con su SELECT, y "Users can read photos from their campaigns"). Ganancia pequeña; se deja para cuando haya una razón de rendimiento medida.
3. **(HECHO 2026-12-29) Funciones `get_*_photo_uploaders`:** migración `20261229000041`: devuelven filas solo a usuarios con un rol de la app (internos o `client`); un usuario sin rol recibe 0. Resultados idénticos para los roles existentes (verificado con ROLLBACK).
4. **(HECHO 2026-12-29) `get_user_role()` en policies:** devolvía un solo rol (`limit 1` sin orden) aunque el usuario tuviera varios, así que un técnico+inspector podía perder el UPDATE de campañas y un analista+técnico perder el acceso a fotos de limpieza/reparación según el orden de las filas. Migración `20261229000040` reescribe las 6 policies a `user_has_any_role(...)`. Verificado con roles múltiples simulados (antes/después), `rls-write-check` ALL MATCH y lecturas sin cambios. Hoy ningún usuario real cambia de acceso (todos los multi-rol tenían un primer rol suficiente); es una corrección de robustez.
5. **Archivos grandes: HECHO (2026-12-29), incluido AnnotateStep.** Divididos sin cambiar comportamiento (tsc, lint, tests de API pública y test dorado):
   - `UploadsPage` 1442 → 59 líneas (`pages/uploads/`), `TurbineDetail` 1357 → 745 (`pages/turbine-detail/`).
   - `repair.service` 1534 → 13 (`services/repair/`: types, helpers, queries, photos, defects), `repairReportPdf.service` 1904 → 316 (`services/repair-report/`), `hoistCertification.service` 1148 → 13 (`services/hoist/`).
   - `translations.ts` 1564 → 18 (`i18n/translations/` por dominio; contenido verificado idéntico, 1242 claves).
   - `ExportPanel` 1744 → 393; la generación del PDF quedó en `export-panel/generateInspectionPdf.ts` (242) + una página por módulo en `export-panel/pdf-pages/`. Protegido por un test dorado: el PDF generado es idéntico byte a byte al de antes (huella SHA-256 con ID de archivo normalizado).
   - `AnnotateStep` 1926 → 28 líneas (HECHO 2026-12-29): todo el estado y los efectos en un solo hook `annotate-step/useAnnotateStep.tsx` (un único dueño del estado, sin cambiar el ciclo de vida) y la vista en regiones sin estado propio: `AnnotateSidebar`, `AnnotateImageToolbar`, `AnnotateCanvas`, `AnnotationPopover`, `AnnotateRightPanel`, `BladeConfirmModal`. Verificado en el navegador contra la base local: DOM idéntico en 11 estados de la pantalla y 0 píxeles distintos en las capturas; dibujar y guardar una anotación produce exactamente las mismas coordenadas que antes. Procedimiento en `tests/e2e/annotate/README.md`.
6. **Cobertura (avance 2026-12-29):** 55 tests unitarios + `pnpm test:e2e:local` (Playwright con Chrome contra el Supabase local: login, dashboard, reparaciones, polipastos, Cargas, anotación y exportación; 3 corridas seguidas en verde) + `pnpm test:rls:local` (matriz de permisos por rol contra la base local, ALL MATCH). Lo que NO se puede llevar a CI hoy: ambas pruebas necesitan una base con el esquema completo y datos, y el repo no la reconstruye (las tablas de la app móvil no están en `supabase/migrations/`). Para CI haría falta un dump de esquema + datos de prueba anonimizados versionado.
7. **Caché de datos (revisado 2026-12-29):** el `staleTime` global de 2 min ya está afinado por query en los casos sensibles (fotos 30-45 min por URLs firmadas, anotaciones 0, progreso con refetch). Se corrigió un caso real: al editar la pala/cara de una foto en Anotar no se refrescaban la lista de fotos ni el mapa foto→pala (caché de 30 min), y el error del guardado se ignoraba. Ahora se valida el error y se invalidan `inspection-photos` y `photo-blade-map` (verificado en el navegador: la miniatura cambia de grupo sin recargar).

### Hallazgos de esta pasada (2026-12-29)
- **Login a veces dejaba la pantalla en blanco** (real, también en producción): al entrar por `/` sin sesión, AuthGuard guarda la ubicación como objeto en `state.from` y Login navegaba dos veces (al enviar y en el efecto) hacia `/`, que compite con la redirección del índice a `/dashboard`. Se reproducía en ~3 de 4 corridas. Arreglado con `utils/loginRedirect.ts` (normaliza el destino, nunca `/` ni `/login`, solo rutas internas) y una única navegación. 6 de 6 corridas correctas después; test unitario agregado.
- **Consultas con cientos de IDs en la URL**: el gráfico "Estado de Sub-activos" pedía las inspecciones de 300+ palas en un solo `in(...)` (11 KB de URL). El gateway local lo rechaza; producción hoy lo acepta, pero crece con cada pala. Pasado a lotes, igual que las búsquedas de fotos por ID en anotaciones y numeración de defectos; los filtros por parque/modelo del dashboard ahora filtran en memoria.

## Decididos: no se tocan
- **46 avisos de lint** (33 `set-state-in-effect`, 6 `exhaustive-deps`, 4 `preserve-manual-memoization`, 2 `refs`, 1 `purity`): son efectos legítimos (precarga de formularios, auto-selección, sincronizar con la URL). Reescribirlos sin poder probar cada pantalla arriesga regresiones. Patrón a usar si algún día se quieren eliminar: ajustar estado durante el render o `key`, pantalla por pantalla.
- **Rol "LEAD"**: es solo una etiqueta del documento de matriz (admin + supervisor), no existe en el sistema.

## Herramientas del repo
| Herramienta | Para qué |
|---|---|
| `node scripts/dump-schema.mjs` | Snapshot DDL de producción en `supabase/schema_snapshot.sql` (sin Docker) |
| `node scripts/rls-write-check.mjs [--with-migration X.sql]` | Prueba UPDATE/DELETE por rol dentro de ROLLBACK contra la matriz; con la opción, verifica una migración antes de aplicarla |
| `node scripts/rls-snapshot.mjs [out.json]` | Filas visibles por rol y tabla (solo lectura). Línea base: `docs/rls-baseline.json` |
| `pnpm test:e2e:local` | Playwright (Chrome instalado) contra el Supabase local en Docker: flujos críticos. Requiere build local y preview en :4173 |
| `pnpm test:rls:local` | Matriz de permisos por rol contra la base local (sin credenciales de prod) |
| `tests/e2e/annotate/` | Comparación del DOM de Anotar en 11 estados (antes/después de un cambio) |
| `pnpm types:gen` | Regenera `src/types/supabase.ts` desde producción |
| `python3 scripts/explicit-select.py` | Convierte `select('*')` a columnas explícitas |
| `python3 scripts/split-components.py` / `prune-unused-imports.py` | Partir componentes grandes y limpiar imports |

Todos los scripts que usan Supabase requieren `set -a; . ./.env.production.local; set +a` en el mismo comando.

## Notas operativas
- Dominios de producción: `insight.core-tec.cl`, `wind-farm-eight.vercel.app`, `wind-farm-dev-ai2.vercel.app`. Un dominio nuevo debe agregarse a `ALLOWED_ORIGINS` (`supabase secrets set ALLOWED_ORIGINS=...`, lista completa separada por comas, admite `*`) o las edge functions dejan de responder al navegador.
- `packageManager` en `package.json` es `pnpm@11.29.1`; la 11.13.0 está rota en Vercel.
- Deploy del front: rebase sobre `origin/main`, merge `--no-ff` a `main`, push, `vercel --prod --yes`, verificar el chunk servido. El push a `main` no despliega solo.
- Migraciones aplicadas con `supabase db query -f` se registran con `supabase migration repair --status applied <versión> --linked`.
