# Requirements: Wind Blade Inspection
> Última revisión completa contra el código: 2026-12-02. Las secciones 1 a 18 se actualizaron a la implementación vigente (verde mate `#5A8F5A` como color de acento, workflow de 4 pasos, Vercel con despliegue manual). Las secciones 19 a 25 documentan los módulos agregados después de julio de 2026. La sección 26 lista las diferencias conocidas.

## 1. Gestión de Autenticación y Sesiones

### Req-1.1: Autenticación por email/contraseña
- El sistema permite iniciar sesión con email y contraseña mediante Supabase Auth (`supabase.auth.signInWithPassword`).
- El formulario se valida con Zod (`loginSchema`: email válido y contraseña no vacía) antes de enviar; los errores se muestran inline.
- Si las credenciales son inválidas se muestra un error claro.
- Al autenticarse, el usuario es redirigido a la ruta desde la que fue enviado al login (`location.state.from`) o, por defecto, a `/dashboard` (la ruta `/` redirige a `/dashboard`).
- Existen dos pantallas de login (`Login.tsx` es la usada en la ruta `/login`; `LoginV2.tsx` existe pero no está enrutada).
### Req-1.2: Control de acceso basado en roles (RBAC)
- El sistema soporta siete roles: `inspector`, `supervisor`, `admin`, `client`, `technician`, `analyst_ss` y `analyst_sr`. Un usuario puede tener varios roles (tabla `user_roles`; `Profile.roles` es la fuente de verdad). Detalle en Req-23.1.
- Además del rol, cada usuario solo accede a los parques que tiene asignados (`wind_farm_user`, Req-23.2).
- Las rutas protegidas (`AuthGuard`) redirigen a `/login` a usuarios no autenticados. `AuthGuard requiredRoles` y `RoleGuard` restringen por rol; `/admin/users` y `/admin/assets` exigen `admin`.
- Las acciones de escritura sobre wind farms, turbines, campañas y documentos de activo requieren rol `supervisor` o `admin` (RLS con `user_has_any_role`).
- Las inspecciones solo las puede modificar su inspector y mientras estén en estado `in_progress` (RLS). Las transiciones de estado las hace la Edge Function (Req-3.3).
- El menú lateral cambia según rol: `supervisor` sin `admin` ve un menú reducido; solo `admin` ve la sección Administración.
### Req-1.3: Gestión de sesión
- La sesión expira tras 30 minutos de inactividad (`SESSION_TIMEOUT_MS = 30*60*1000`): `useAuthBootstrap` reinicia un temporizador con la actividad del usuario (escritura al store limitada por throttle) y al vencer llama a `authService.logout()` y `clearAuth()`.
- El refresh de tokens lo maneja transparentemente supabase-js (`persistSession: true`); el estado de auth se inicializa con `onAuthStateChange` (evento `INITIAL_SESSION`) y un timeout de seguridad, sin llamar `getSession()`.
- Al expirar, `AuthGuard` redirige a `/login`. (Pendiente: no se muestra mensaje explicativo de sesión expirada.)
### Req-1.4: Selector de idioma
- La interfaz soporta español (`es`, idioma por defecto) e inglés (`en`) con selector en el TopBar; la elección se persiste en `localStorage` (`locale`). Las traducciones están en `src/i18n/translations.ts`.
### Req-1.5: Perfil de usuario
- La página `/profile` permite ver y editar los datos propios (nombre, apellido, RUT, etc.) del usuario autenticado, con validación de RUT (`validateRut`/`formatRut`).
---

## 2. Gestión de Activos (Wind Farms, Turbines, Blades)

### Req-2.1: Estructura jerárquica de activos
- Los activos se organizan jerárquicamente: Wind Farm → Turbine → Blade.
- Cada turbina posee exactamente 3 palas (blades), creadas automáticamente al registrar la turbina.
- Los nombres de wind farms deben ser únicos.

- Las 3 palas se crean por trigger `create_blades_for_turbine`; `wind_farm.name` es `unique`; `blade` tiene `unique(turbine_id, position)`.
### Req-2.2: CRUD de activos
- Los usuarios con rol `supervisor` o `admin` pueden crear, editar y eliminar wind farms y turbines (RLS). La pantalla de administración `/admin/assets` (`AssetsAdmin`) es exclusiva de `admin`.
- La eliminación de un parque se hace con el RPC de borrado en cascada (`delete_wind_farm_cascade`) y `DeleteWindFarmDialog`; el borrado de una turbina usa `useDeleteTurbine`. Siempre hay diálogo de confirmación (`ConfirmDialog`/`DeleteWindFarmDialog`), con mensajes de error mapeados (`windFarmDeleteErrorMessage`).
- La creación de parques usa un RPC (`create_wind_farm`) y el alta masiva de turbinas por importación (`useImportTurbines`, `turbine-import.service`).
### Req-2.3: Visualización de activos
- El árbol expandible `AssetTree` con carga diferida y el panel de detalle `AssetDetailPanel` existen en la página `/assets` (`Assets.tsx`).
- La navegación principal de activos es `/assets-wind` (dashboard de parques), `/assets-wind/:id` (ficha del parque) y `/assets-wind/:windFarmId/subasset/:turbineId` (detalle de turbina); ver secciones 13-15. La ruta `/assets-wind/:windFarmId/turbine/:turbineId` solo redirige (`TurbineRedirect`).
- La interfaz es responsive (`responsive.css`).
---

## 3. Inspecciones

### Req-3.1: Creación de inspecciones
- Las inspecciones se crean desde `/inspections/new` (`NewInspection`, Req-18): se elige parque, nombre de campaña, tipo (`blades`/`tower`), método (`skyvisor`/`external`), fecha y turbinas, validado con `newCampaignInspectionSchema`. Se crea una campaña y una inspección por pala/turbina en etapa `planned`.
- Al crear se navega al flujo de la inspección o a la lista según el caso (Req-18). El hook `useCreateInspection` (inspección individual asociada a una pala) existe pero no es el flujo principal.
### Req-3.2: Listado y filtrado de inspecciones
- `/inspections` muestra un listado paginado (20 por página) con columnas ordenables (fecha creación, fecha programada, estado; orden en cliente).
- Se filtra por estado (`in_progress`, `completed`, `approved`) y rango de fechas. (No hay filtro por turbina ni wind farm.) Los filtros activos se muestran como chips con opción de quitar y limpiar.
- Estado vacío con `EmptyState`.
- Las vistas operativas son `/inspections/ongoing` (en curso), `/inspections/reports` (informes) y `/inspections/upload` (cargas, Req-24).
### Req-3.3: Máquina de estados de inspección
- El campo `status` de la inspección solo tiene los valores `in_progress` → `completed` → `approved` (`INSPECTION_STATUSES`, CHECK de la tabla). `scheduled` no existe como estado.
- El avance operativo se modela aparte con el campo `stage`: `planned` → `inspect` → `annotate` → `analyze` → `report` (`INSPECTION_STAGES`), que se actualiza desde los servicios (subida de fotos → `inspect`, anotación → `annotate`, defectos → `analyze`).
- Solo el inspector asignado (`inspector_id = user.id`) puede completar una inspección `in_progress`. Solo `supervisor` o `admin` (tabla `user_roles`) puede aprobar una inspección `completed`.
- Las transiciones las ejecutan las Edge Functions `complete-inspection` (status→`completed`, stage→`report`, `completed_at`) y `approve-inspection` (status→`approved`, `approved_by`), que validan JWT, rol y estado previo (respuestas 401/403/404/422).
- Los hooks `useCompleteInspection`/`useApproveInspection` existen, pero la UI actual no los invoca (no hay botón de completar/aprobar fuera del flujo).
### Req-3.4: Inmutabilidad post-completado
- Una inspección `completed` o `approved` no se puede modificar por RLS: las políticas de UPDATE de inspección, y de INSERT/UPDATE/DELETE de evidencia y defectos, exigen `status = 'in_progress'` y que el usuario sea el inspector. (Excepción: los defectos se insertan con política para `authenticated`, ver 20260914000002.)
- La edición de campos de reporte (comentario, recomendación) se hace a nivel de campaña/informe (ver secciones 17 y 25).
### Req-3.5: Detalle de inspección (reemplazado por el workflow de 4 pasos)
- No existe una página de detalle de inspección con pestañas Evidencia/Defectos/Línea de tiempo. El detalle de una inspección es el flujo de 4 pasos `/inspections/:id/workflow?step=1..4` (Planned/Inspect → Annotate → Analyze → Results; ver Req-17), con stepper (`WorkflowStepper`) y acciones por paso.
### Req-3.6: Inspecciones por campaña y etapas operativas
- Cada inspección pertenece a una campaña (`campaign_id`) con estado propio (`awaiting_photos`, `photos_uploaded`, `annotating`, `completed`). Cada inspección tiene además una etapa (`planned`, `inspect`, `annotate`, `analyze`, `report`) independiente del `status` (`in_progress`, `completed`, `approved`).
- La etapa avanza automáticamente: subir fotos → `inspect`; anotar → `annotate`; crear/analizar defectos → `analyze`; completar → `report`.
### Req-3.7: Flujo del workflow de inspección
- El detalle de una inspección es `/inspections/:id/workflow?step=N` con un stepper de 4 pasos (Req-17). La ruta `/assets-wind/:windFarmId/turbine/:turbineId` redirige al paso 4 del workflow.
---

## 4. Evidencia (Fotos/Imágenes)

### Req-4.1: Subida de evidencia
- La subida de fotos de inspección se hace en el flujo de la inspección (paso Inspect, `InspectStep`) y en `/inspections/upload` (`UploadsPage`, `drone-upload.service`), contra el bucket `inspection-photos`. El servicio `evidenceService.uploadEvidence` (bucket `evidence`) sigue en el código pero su galería no está enrutada.
- Validación en cliente: solo `image/jpeg` e `image/png`, tamaño máximo 20 MB (`MAX_FILE_SIZE_BYTES = 20_971_520`).
- Se extrae geolocalización EXIF cuando existe (`extractGeoLocation`) y se guarda en `geo_lat`/`geo_lng`.
- Se muestra progreso de subida.
### Req-4.2: Galería de evidencia
- `EvidenceGallery` (cuadrícula de miniaturas con `transform {width:300,height:300,resize:'contain'}`, lightbox y drag & drop) existe como componente pero no está montada en ninguna página. Las fotos de inspección se ven y gestionan en los pasos Inspect/Annotate/Analyze del workflow, con visor con zoom, rotación, ajustes de brillo/contraste/saturación y vista 360° de pala (ver Req-17).
### Req-4.3: Almacenamiento
- Buckets privados en Supabase Storage: `evidence` y `reports` (creados en migración 20240101000004); `inspection-photos` (fotos del workflow y de la app móvil de reparación/limpieza/polipastos) y `asset-documents` (documentos de activos) se crearon fuera de las migraciones del repo.
- Políticas: `evidence` — lectura para autenticados, subida/borrado para inspectores; `reports` — lectura y subida para autenticados.
### Req-4.4: Cargas masivas de fotos (drone)
- `/inspections/upload` permite cargar fotos de drone por inspección o campaña (`drone-upload.service`), con estado de carga por campaña (`/campaigns/:id/upload`). Las fotos se guardan en el bucket `inspection-photos`.
---

## 5. Defectos

### Req-5.1: Registro de defectos
- Los defectos se crean desde la anotación de fotos (paso Annotate: tabla `annotation` con `is_defect`, tipo, causa raíz, siguiente paso) y se materializan en `defect` con identificador numerado (`defect_number`, `defect_identifier`, `defectNumbering.ts`). Cada defecto incluye tipo, severidad 1-5, distancia a la raíz, ancho/alto (cm), siguiente paso (`next_step`), descripción e imágenes enlazadas.
- Validación Zod: `defectSchema` (tipo enum, severidad entera 1–5, distancia ≥ 0). `DefectPanel` usa `defectSchema.safeParse`, pero el panel no está montado; el alta efectiva está en AnnotateStep.
- Los defectos pueden importarse desde Excel de campañas de reparación (`defect_import_records`).
### Req-5.2: Clasificación y severidad
- Tipos de defecto (`DEFECT_TYPES`): `le_erosion`, `vortex`, `paint_defect`, `crack`, `delamination`, `lightning_damage`, `other`; además se aceptan los tipos de anotación configurables (`useAnnotationTypes`; migración `defect_type_check_annotation_types`).
- Severidad 1 a 5 (`SEVERITIES`) con indicadores de color. Existe el flag de defecto resuelto (`useDefectResolvedToggle`) y comentarios por defecto (`useDefectComments`, `DefectComments`).
### Req-5.3: Panel de defectos
- La gestión de defectos está en el paso Analyze del workflow (`AnalyzeStep`), en `TurbineDetail` embebido como paso 4 (`DefectDetailPanel`, `DefectEditForm`, `DefectCompareViewer`, `DefectImageViewer`) y en la vista de defectos de parque (sección 14, `DefectsWindFarmTab`/`DefectsTable`). Se permite editar, borrar (`useDefectDelete`), marcar resuelto, comentar y ver historial (`useDefectHistory`). Vincular/desvincular imágenes se hace desde esos visores. `DefectPanel` ya no se usa.
### Req-5.4: Anotaciones, comentarios e historial
- Las anotaciones (`annotation`, `annotation_comments`) se pueden marcar como defecto (`is_defect`), llevan tipo, causa raíz y siguiente paso, y admiten comentarios y etiquetas de foto (`usePhotoTags`). Los defectos tienen historial de cambios y estado resuelto.
---

## 6. Dashboard

### Req-6.1: Visualización de métricas
- El dashboard (`/dashboard`) presenta 4 gráficos en dos filas: fila superior Inspection Pipeline (más angosto) + Defects Spread (ancho); fila inferior Inspection Operations (ancho) + Subassets Status (angosto).
  - **Inspection Pipeline**: barras con 5 etapas (`planned`, `inspect`, `annotate`, `analyze`, `report`), no 6.
  - **Defects Spread**: barras apiladas por categoría de defecto × severidad 1-5.
  - **Inspection Operations**: barras agrupadas por mes (`planned`, `done`, `toPlan`).
  - **Subassets Status**: dona con 3 segmentos `recent`/`moderate`/`overdue` según antigüedad de la última inspección.
- Gráficos con Recharts, paleta mate y sobria. Existen además gráficos de campaña (`CampaignTypeChart`, `CampaignCategoryChart`) usados en otras vistas.
### Req-6.2: Filtros por gráfico
- Cada gráfico tiene controles de filtro independientes.
- Los gráficos se actualizan de forma asíncrona al cambiar filtros.
- Se manejan estados de carga, error y vacío por cada gráfico.

- Filtros por tipo de subactivo, parque, modelo y severidad en `useDashboardFilters`; cada `ChartCard` tiene estados `isLoading`/`isError`/`isEmpty`.
### Req-6.3: Agregaciones
- Los datos del dashboard se calculan en el cliente con consultas de Supabase (`dashboardService` con `supabase.from('inspection'/'blade'/…)`) filtradas por RLS, y React Query. La Edge Function `dashboard-aggregate` existe y verifica JWT, pero el frontend no la invoca (no hay `functions.invoke('dashboard-aggregate')` en src).
### Req-6.4: Dashboards específicos
- Además del dashboard principal, existen el dashboard de parques (`/assets-wind`) y el de defectos de parque, cada uno con filtros y exportación a CSV/Excel (`csv-export`, `ExportButton`, ExcelJS).
---

## 7. Reportes

### Req-7.1: Reporte de inspección individual
- El PDF de inspección se genera en el cliente con jsPDF/jspdf-autotable (`reportPdf.service.ts`, con página de firmas `reportSignaturePage.ts`) desde el paso 4 del workflow / `ExportPanel`, e incluye datos, defectos y evidencia. Se guarda en el bucket `reports` y se registra en la tabla `report` (`pdfStorage.ts` usa además IndexedDB `core-insight-reports` como caché local).
- Existen informes PDF adicionales: reparación (`repairReportPdf`), limpieza (`cleaningReportPdf`) e informe de certificación de polipastos (`hoistCertificationReportPdf`), ver secciones 19-25.
- La Edge Function `generate-report` existe (en `reportsService.generateInspectionReport`) pero el hook `useReportGeneration` no tiene consumidores en la UI.
### Req-7.2: Reporte consolidado
- El informe consolidado por parque existe como Edge Function `generate-consolidated-report` y en `reportsService.generateConsolidatedReport`, sin consumidor en la UI actual. El informe global vigente es el de campaña (`/campaigns/:id/results`, sección 16B), que agrupa defectos por turbina y severidad y admite comentario y recomendación (migración `campaign_report_comment_recommendation`).
### Req-7.3: Visualización de reportes
- La página de informes es `/inspections/reports` (y alias `/reports`): tabla con columnas fecha de inspección, activo, subactivo, tipo, defectos, nota y descarga de PDF (`Reports.tsx`). Solo lista inspecciones finalizadas (`listFinalizedInspections`). No hay vista dividida con preview. El PDF se descarga desde `storage_path`; si no existe se indica generarlo desde el paso 4.
### Req-7.4: Otros informes PDF
- La aplicación genera, en el cliente, informes PDF de reparación, limpieza de turbina y certificación de polipastos (servicios `repairReportPdf`, `cleaningReportPdf`, `hoistCertificationReportPdf`) con página de firmas del gestor documental (`reportSignaturePage`, `DocumentManagerSignature`).
---

## 8. Historial y Búsqueda

### Req-8.1: Historial de inspección por pala
- El historial de inspecciones por pala está implementado como hook (`useBladeHistory`) pero no tiene consumidores en ninguna pantalla. El historial vigente es: tabla de inspecciones por turbina en `SubassetDetail`, historial por defecto (`useDefectHistory`) y comparación de inspecciones (`/compare`, `ComparePage`, `DefectCompareViewer`).
### Req-8.2: Búsqueda global
- La búsqueda global está parcialmente implementada: `historyService.globalSearch` busca por nombre en wind farms (`ilike`, límite 5) y devuelve 5 inspecciones sin filtrar por la consulta; el hook `useGlobalSearch` (mínimo 2 caracteres) no tiene consumidores. El `TopBar` no tiene barra de búsqueda (`onSearch` es un no-op en `Layout.tsx:132`). La búsqueda efectiva es local por pantalla (`SearchBar` en `/assets-wind`).
### Req-8.3: Comparación y compartir resultados
- `/compare` permite comparar inspecciones/defectos lado a lado (`ComparePage`, `DefectCompareViewer`). `/shared/:windFarmId/:turbineId` expone una vista pública de resultados sin autenticación (`SharedResults`) y `SharePopover` genera el enlace.
---

## 9. Interfaz de Usuario y Diseño

### Req-9.1: Sistema de diseño
- Tokens CSS en `src/components/design-system/tokens.css` (colores primario/neutros/semánticos, tipografía Inter y JetBrains Mono, espaciado base 8px, sombras, radios), más `tailwindcss` v4 (`@tailwindcss/vite`) y utilidades `clsx`/`tailwind-merge`/`class-variance-authority`; primitivas Radix UI (dialog, select, tabs, tooltip, etc.).
- Existe `ThemeProvider` (`light`/`dark`/`system`, persistido en localStorage y `data-theme`) y tokens oscuros (`[data-theme="dark"]`), pero no hay toggle de tema en la UI (`useTheme` sin consumidores).
- `prefers-reduced-motion` se respeta en `tokens.css`.
- Internacionalización: `LanguageProvider` con `es` (por defecto) y `en`, selector en el TopBar y traducciones en `src/i18n/translations.ts`.
### Req-9.2: Componentes reutilizables
- Arquitectura atómica: atoms (Avatar, Badge, Button, ExportButton, FilterSelect, Icon, Input, LoadingSplash, Skeleton, Tooltip), molecules (AssetSelector, CategoryBadgesBar, DatePickerField, DefectComments, EmptyState, FilterChip, FormField, NavItem, SearchBar, SegmentedControl, SharePopover, StatCard, TabBar, TablePagination, Toast, WorkflowStepper) y organisms (Sidebar, TopBar, Breadcrumbs, Layout, ConfirmDialog, ChartCard, AssetTree, y los de workflow/campaña/reparación). `Breadcrumbs` se usa en `Layout`.
### Req-9.3: Notificaciones
- Notificaciones con un sistema propio de toasts (`toastStore` de Zustand + `ToastContainer` + `Toast`) con variantes éxito/error/info y auto-descarte configurable (`autoDismissMs`, por defecto 5000 ms). La dependencia `sonner` está instalada pero no se usa en `src`. Algunas pantallas aún usan `alert()` (p. ej. descarga en Reports). No hay centro de notificaciones/campana.
### Req-9.4: Layout y navegación
- El layout (`Layout`) incluye `Sidebar` con secciones (Resumen, Activos, Inspecciones, Administración solo para admin, Cuenta), `TopBar` con idioma y menú de usuario, y `Breadcrumbs`. Las páginas se cargan con lazy loading y un `LoadingSplash` común (`AuthGuard`/`Suspense`).
---

## 10. Manejo de Errores y Validación

### Req-10.1: Manejo centralizado de errores
- Existe `mapSupabaseError` (`src/utils/error-mapper.ts`) que mapea códigos Postgres (23505 conflicto, 23503 restricción, 23514 validación, 42501 permisos, PGRST116 no encontrado) a `AppError`, pero no se invoca desde ningún servicio ni pantalla. En la práctica, cada servicio/pantalla lanza `error` de Supabase o clases propias (`TransitionError`, `EvidenceServiceError`) y se muestra por toast o mensaje inline (p. ej. `windFarmDeleteErrorMessage`, mensajes de `admin-users`). Mensajes del mapper en inglés.
### Req-10.2: Validación del lado del cliente
- Los formularios principales se validan con esquemas Zod 3 (`safeParse`) en `src/utils/validation.ts`: `loginSchema`, `windFarmSchema` (incluye `manager_name` obligatorio), `turbineSchema`, `bladeSchema`, `inspectionSchema`, `defectSchema`, `newCampaignInspectionSchema`; más validadores manuales `validateRut`, `formatRut`, `validatePassword`. Los errores se muestran inline en `FormField`. Otros formularios (repair, quotes, hoist, usuarios) no usan Zod. No hay scroll-to-first-error.
### Req-10.3: Pruebas automatizadas
- Vitest (`tests/unit`, `tests/integration`, `tests/property` con fast-check, `src/**/__tests__`) y Playwright (`tests/e2e`, `tests/smoke`). Scripts: `test`, `test:coverage`, `test:e2e`, `test:smoke`, `test:security`.
---

## 11. Infraestructura y Despliegue

### Req-11.1: Stack tecnológico
- Frontend: Vite 8 + React 19 + TypeScript 6 (`~6.0.2`), React Router 7, Tailwind CSS 4.
- Estado: Zustand 5 (auth y toasts), TanStack React Query 5 (server state).
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions Deno) con `@supabase/supabase-js` 2.x.
- Gráficos: Recharts 2.15. Iconos: Lucide React. Validación: Zod 3.25.
- UI: Radix UI, cmdk, motion, sonner (sin uso).
- Documentos y mapas: jsPDF 4 + jspdf-autotable, ExcelJS 4.4, OpenLayers (`ol`) para mapas, tesseract.js (OCR).
- Gestor de paquetes: pnpm. Tests: Vitest 4, Testing Library, fast-check, Playwright.
### Req-11.2: Despliegue frontend
- La aplicación se despliega en Vercel (proyecto dev-ai2/wind-farm, alias wind-farm-eight.vercel.app) como SPA con rewrite `/((?!assets/).*)` → `/index.html` (`vercel.json`).
- El despliegue automático por Git está desactivado (`git.deploymentEnabled`: `main: false`, `session/*: false`): el push a `main` NO despliega. El despliegue a producción es manual con `vercel --prod --yes` tras rebase/merge a `main`.
- Variables de entorno: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Vercel y `.env.production.local`); `VITE_FF_NEW_LAYOUT` en la plantilla. Ambiente local con Supabase en Docker (`.env.local`, ver docs/ENVIRONMENTS.md); los previews de Vercel apuntan a producción.
### Req-11.3: Despliegue backend
- Las migraciones están en `supabase/migrations/` y se aplican con Supabase CLI (`supabase db push` / `supabase db query --linked -f`). Las tablas y RPC del equipo móvil (repair, quote, work_order, cleaning_*, hoist_cert_*) y los buckets `inspection-photos` y `asset-documents` no están en las migraciones: se crean fuera del repo (el entorno local se clona con `supabase db dump`).
- Edge Functions en `supabase/functions/`: `admin-users`, `approve-inspection`, `complete-inspection`, `dashboard-aggregate`, `generate-consolidated-report`, `generate-report`, `ocr-coating-method`, con CORS compartido (`_shared/cors.ts`, `Access-Control-Allow-Origin: *`). Se despliegan con `supabase functions deploy <nombre>`.
- `ocr-coating-method` está definida pero sin invocación en `src`; hoy el OCR se hace en cliente con tesseract.js (`src/utils/coatingMethod.ts`).
### Req-11.4: CI/CD
- GitHub Actions (`.github/workflows`): `ci.yml` (push a `main`, `feat/**`, `fix/**`, `chore/**` y PR a `main`) ejecuta lint + `tsc -b`, tests unitarios con cobertura (Vitest) y escaneo de seguridad (`pnpm audit`, con `continue-on-error`); `e2e.yml` corre Playwright (chromium) contra los Preview deployments de Vercel (`deployment_status`, entorno ≠ Production); `smoke.yml` corre Playwright `smoke` contra Production al completarse un deployment. Node 20, pnpm 9.
- Como el despliegue de Vercel es manual (Req-11.2), `e2e.yml` y `smoke.yml` solo se disparan cuando hay un deployment. El build (`tsc -b && vite build`) se verifica localmente con `pnpm run build`.
- Script `pnpm release` (patch/minor/major) sube versión, crea tag y hace push.
### Req-11.5: Ambientes
- Ambiente local: Supabase en Docker (API :54331, Postgres :54332) con `supabase/seed.sql`; el build `--mode development` usa datos locales. Producción: proyecto Supabase `esphlzrzwmzeozjmyvqm` y Vercel (despliegue manual). No existe staging (retirado el 2026-10-31).
### Req-11.6: Edge Functions sin uso en la UI
- Quedan desplegables pero sin consumidor en el frontend: `dashboard-aggregate`, `generate-report`, `generate-consolidated-report` (hook sin uso) y `ocr-coating-method` (OCR en cliente con tesseract.js). Documentarlas como disponibles o retirarlas.
---

## 12. Seguridad

### Req-12.1: Row Level Security (RLS)
- RLS habilitado en las tablas del esquema (migraciones y esquema de producción). Políticas por rol con funciones `SECURITY DEFINER` `user_has_any_role(text[])`/`get_user_role()` y `user_can_access_farm()`, endurecidas y optimizadas (`harden_functions`, `optimize_rls`, `grant_trigger_executors`).
- SELECT de `wind_farm`, `turbine`, `blade`, `inspection`, `evidence`, `defect` y `defect_image` exige parque asignado (`user_can_access_farm()`, Req-23.2). Las demás tablas permiten lectura a autenticados.
- INSERT/UPDATE/DELETE se restringe por rol (`supervisor`/`admin` para activos, campañas y documentos; `inspector` propietario y `in_progress` para inspecciones, evidencia y defectos; solo `admin` gestiona `user_roles` y `wind_farm_user`). Los defectos aceptan INSERT de `authenticated` (migración 20260914000002).
- El rol `client` no puede escribir fotos de selección en reparación/limpieza/polipastos (RLS).
### Req-12.2: Almacenamiento seguro
- Todos los buckets son privados (`public=false`); el acceso a archivos es por URL firmada (`createSignedUrl`) o descarga autenticada.
- `evidence`: lectura para autenticados; subida/borrado para inspectores. `reports`: lectura y subida para autenticados. `inspection-photos` y `asset-documents`: fuera de las migraciones; la app móvil escribe las fotos de reparación/limpieza/polipastos, y la web solo escribe la selección para el informe (el rol `client` no puede, por RLS).
### Req-12.3: Edge Functions seguras
- Todas las Edge Functions con lógica de usuario (`admin-users`, `approve-inspection`, `complete-inspection`, `dashboard-aggregate`, `generate-report`, `generate-consolidated-report`) leen el header `Authorization`, validan con `supabaseUser.auth.getUser()` y responden 401 si falta o es inválido. Los roles se resuelven en la tabla `user_roles` (multi-rol) con cliente service-role: `admin-users` exige `admin`; `approve-inspection` exige `supervisor` o `admin`; `complete-inspection` exige ser el inspector asignado.
- Auditoría de cambios de estado: parcial. `approve-inspection` guarda `approved_by`; `complete-inspection` guarda `completed_at`. No hay tabla de auditoría genérica de actor/timestamp por transición. Existe historial de defectos (`useDefectHistory`).
### Req-12.4: Administración de usuarios por Edge Function
- `admin-users` (solo `admin`) gestiona usuarios: `listFarms`, `create`, `update` (nombre, apellido, RUT, roles, contraseña, parques asignados) y eliminación con `ON DELETE SET NULL` en referencias (migración `user_delete_set_null`). Las operaciones con `service_role` solo se ejecutan en la función, nunca en el cliente.
---

## 13. Módulo de Gestión de Parques Eólicos — Vista de Assets (Wind Farms Dashboard)

### Req-13.1: Navegación por Pestañas (Tabs)
Alternar entre tres pestañas sin recargar: **Activos** (en: Assets), **Defectos** (Defects) y **Mapa Global** (Global Map), todas dentro de la ruta `/assets-wind` (pestaña de estado local, sin ruta propia). La pestaña **Activos** está activa por defecto. La pestaña activa se muestra con texto en negrita (600) y línea inferior de 2px en color #383838; las inactivas con texto gris (neutral-500) y sin línea. Los textos de pestañas dependen del idioma (es: Activos / Defectos / Mapa Global). El ítem de menú lateral que lleva a esta vista se llama "Parques Eólicos" dentro de la sección "Parques".
### Req-13.2: Búsqueda y Filtrado Global
La barra de búsqueda tiene placeholder "Buscar y filtrar" (en: "Search all and filter") con icono de lupa, centrada en el encabezado y de 280px de ancho. Filtra por coincidencia de texto sobre el nombre del parque (en la pestaña Activos) con debounce de 300 ms. El mismo texto de búsqueda se comparte con la pestaña Defectos. Al buscar se vuelve a la página 1. Si no hay resultados se muestra el estado vacío "No se encontraron parques eólicos".
### Req-13.3: Tabla de Activos (Wind Farms)
Tabla de parques con columnas (todas ordenables): **Nombre del Activo** (Asset Name), **Cantidad de SubActivos** (turbinas), **# Inspecciones** (cuenta única de inspecciones por ambas rutas blade_id y turbine_id), **Potencia Total** (suma de `power_kw` de las turbinas, mostrada con separador de miles; en kW, no MW), **Fecha de Puesta en Marcha** (Powering Date, formato m/d/aaaa; "—" si vacío) e **Inspección más Antigua** (menor created_at). El nombre se muestra en color primario #5A8F5A, peso 500, alineado a la izquierda; las demás columnas centradas. Cabeceras: fondo neutral-50, texto 600 de 12px, borde inferior 2px; filas con borde inferior 1px #E5E7EB y resaltado hover neutral-50. Clic en una fila navega a `/assets-wind/:id` (detalle del parque). El rol supervisor solo ve el parque f0000000-0001-4000-8000-000000000001.
### Req-13.4: Ordenamiento de Columnas
Clic en una cabecera ordena asc/desc (mismo campo alterna; campo nuevo empieza asc y vuelve a página 1). Orden inicial: Nombre ascendente. El indicador de orden es un carácter de texto "↑" / "↓" junto al texto de la cabecera activa (no icono). La tabla de Activos ordena en el cliente.
### Req-13.5: Paginación de Datos
Paginación con selector de filas por página (5, 10, 25, 100; valor por defecto en Activos: 10), etiqueta "Filas por página:" (en: "Rows per page:"), rango "1-10 of N" (texto "of" no traducido) y botones con iconos ChevronLeft/ChevronRight, deshabilitados (gris neutral-300) en primera/última página. Se ubica abajo a la derecha.
### Req-13.6: Skeleton Loader en Carga
Mientras carga, se muestran filas Skeleton (rectángulos de 48px de alto) en número igual a las filas por página seleccionadas.
### Req-13.7: Especificación Visual (UI)
Contenedor: tarjeta blanca (neutral-0), borde redondeado 8px, sombra `0 1px 3px rgba(0,0,0,0.08)`, márgenes inferior/laterales var(--space-4). Tipografía: `--font-family-sans`. Título "Parques Eólicos" (en: "Wind Farms") en #111827, peso 700, con borde izquierdo de 4px en #5A8F5A (verde mate), alineado arriba a la izquierda; encabezado en grilla de 3 columnas (título | búsqueda centrada | vacío). La paleta general es de tonos mate: verde primario #5A8F5A (hover #4A7A4A), primary-600 #383838. El paginador va abajo a la derecha. El hover/focus de la barra de búsqueda ya no es azul #0070F3 (usa tokens del design system).
### Req-13.8: Carga Inicial Asíncrona
- Al acceder a la ruta `/assets-wind`, la pestaña Assets carga los registros disponibles de forma asíncrona desde la base de datos.
- Se integra con React Query para manejo de estado del servidor (cache, refetch, loading, error).


### Req-13.9: Mapa Global
La pestaña **Mapa Global** muestra un mapa interactivo (OpenLayers, `GlobalMap`) con un marcador por cada parque eólico (icono de turbina azul #1976D2). Al hacer clic en un marcador se navega al detalle del parque (`/assets-wind/:id`). Los datos provienen del hook `useWindFarms` y, para el rol supervisor, solo se muestra el parque permitido.
### Req-13.10: Restricción por rol
Si el usuario tiene rol supervisor (sin rol admin), la vista de Parques solo muestra el parque con id f0000000-0001-4000-8000-000000000001, tanto en la tabla de Activos como en el Mapa Global. El menú lateral de este usuario es reducido.
### Req-13.11: Navegación en menú
El menú lateral agrupa esta vista en la sección **Parques** con el ítem **Parques Eólicos** (ruta `/assets-wind`). El administrador además tiene la gestión de Parques en Administración (`/admin/assets`).
### Req-13.12: Internacionalización
Todos los textos de las pestañas, columnas, paginación, buscador, estados vacíos y panel de defectos se resuelven con el sistema i18n (`useLanguage` + `translations.ts`) en español e inglés.
---

## 14. Módulo de Gestión de Defectos — Vista de Defects (Wind Farms)

### Req-14.1: Navegación y Contexto de Pestañas
La vista Defectos es una pestaña dentro de `/assets-wind` (no existe la ruta `/defects-wind`) y NO es la pestaña activa por defecto: por defecto se abre **Activos**. La pestaña activa se indica con línea inferior de 2px #383838 (no #00A3E0) y texto en negrita; las inactivas, texto gris sin línea.
### Req-14.2: Exportación de Datos
Botón **EXPORTAR LISTA** (en: "Export List", en mayúsculas por CSS) con icono de descarga (Download; Loader2 girando mientras exporta y botón deshabilitado), ubicado en una barra de herramientas encima de la tabla dentro de la pestaña Defectos (no junto a las pestañas). Estilo: fondo verde mate #5A8F5A (hover/cargando #4A7A4A), texto blanco, borde redondeado, peso 600. Al hacer clic descarga un archivo **XLSX** (`defects-export-AAAA-MM-DD.xlsx`; no CSV) generado con ExcelJS: hoja "Defects", logo, título "Defects Export - All Wind Farms", cabeceras verdes #5A8F5A con texto blanco y columnas: #, Asset, Turbine, Type, Category, Blade, Side, Distance (m), Size (cm), Resolved, Next Step, Photo (con imagen del defecto). La exportación respeta SOLO el texto de búsqueda activo (no el orden ni la página; trae hasta 10000 filas).
### Req-14.3: Tabla Dinámica de Defectos
Tabla paginada de defectos con columnas (en es): **Turbina**, **Modelo**, **Tipo**, **Tamaño del defecto (cm)** ("ancho x alto"; "—" si ambos son 0; no ordenable), **Categoría** (badge), **Acción** (badge con icono; no ordenable), **Siguiente paso**, **Pala** (A/B/C), **Cara** (LE/TE/SS/PS), **Distancia a raíz (m)** y **Resuelto** (punto verde #27AE60 si está resuelto, vacío si no). La columna **Asset/Activo ya NO existe** en la tabla (solo en la exportación y en la búsqueda). Cabeceras en mayúsculas, 10px, peso 600, color #4B5563, fondo neutral-50, con icono de filtro y flecha ↑/↓ en la columna activa; orden inicial por nombre de activo ascendente. Badge de categoría (texto blanco, radio 4px): 1 o menos #22C55E (verde), 2 #6B7280 (gris), 3 #F2994A (naranja), 4 #E06300 (naranja oscuro), 5 o más #DC2626 (rojo). Badge de acción (texto blanco 10px, icono llave inglesa; llave tachada si urgencia baja): urgencia alta #D35400, media #E88B00, baja #27AE60; si no hay texto de acción se calcula: categoría >=4 "Repair" (alta), 3 "Monitor closely" (media), otro "Monitor" (baja). Tipos de defecto se muestran con `DEFECT_TYPE_DISPLAY_LABELS`. Fila seleccionada: fondo rgba(25,118,210,0.08); hover #F9FAFB. Líneas divisorias #E5E7EB.
### Req-14.4: Paginación
Paginación igual que Req-13.5 con opciones 5, 10, 25, 100 y valor por defecto 25; rango "1-25 of N"; etiqueta "Filas por página:". Se muestra solo cuando termina de cargar y va en una barra inferior con borde superior #E5E7EB. La paginación y el orden se resuelven en el cliente (listDefectsDashboard trae todos y luego corta con slice).
### Req-14.5: Panel de Detalle Lateral (Drawer/Sidebar)
Al haber defectos, se muestra un panel lateral derecho de ~30% (flex 0 0 30%) y la tabla ocupa 70%; el panel tiene scroll vertical propio (overflowY auto), fondo blanco, borde izquierdo #E0E0E0 y sombra. Contenido: **Encabezado** con el tipo del defecto (16px, negrita, color #5A8F5A) con icono de enlace externo y un icono de lápiz (editar) a la derecha; **Categoría** (mismo badge, 13px; el panel usa gris #6B7280 para categoría <=2); **Estado** con switch (apagado #BDBDBD = no resuelto, #27AE60 = resuelto; aria "Marcar como resuelto/no resuelto"); **Tamaño del defecto** "ancho x alto"; **Cara de pala**; **Causa raíz**, **Siguiente paso** y **Nota** (cada una solo si tiene valor). Debajo: Comentarios, esquema de pala (a la derecha, 100px) y visor de imagen con icono de pantalla completa (Maximize2, abre la imagen en pestaña nueva). Si no hay defecto seleccionado: "Seleccione un defecto para ver detalles". Si no hay defectos el panel no se muestra y la tabla ocupa 100%.
### Req-14.6: Sección de Comentarios
Sección **Comentarios (N)** (en: "Comments") con autor, texto y fecha (m/d/aaaa) de cada comentario, orden descendente por fecha (más recientes primero). Mientras el defecto no esté resuelto solo se muestra el comentario más reciente; si el defecto está resuelto se muestran todos (con scroll de máx. 200px). Campo de entrada con placeholder "Nuevo comentario" (en: "New comment") y botón de envío con icono Send (gris si vacío, color primario si hay texto); Enter envía (Shift+Enter no). El comentario se agrega con useMutation sin recargar. Mostrar 'Unknown' si no hay autor. Al "Cerrar" un defecto desde el formulario de edición se agrega automáticamente el comentario "Defecto cerrado".
### Req-14.7: Visualizador de Imagen del Defecto
Visor de imagen del defecto de 250px de alto con fondo neutral-100, imagen de evidencia real (vía annotation → inspection_photo) con rectángulo de anotación rojo #FF0000 (trazo 2.5, rotación según annotAngle) superpuesto; sin imagen muestra "Sin imagen disponible". Barra inferior: botón **COMPARAR** (en: Compare; contorno y texto #5A8F5A, mayúsculas) a la izquierda y grupo de zoom a la derecha con "-", indicador "x1.00" y "+" (borde #5A8F5A). Comparar abre `/compare?...` en una pestaña nueva con imagen, tipo, severidad, distancia, cara, pala, bladeId e inspectionId.
### Req-14.8: Esquema de Pala (Blade Diagram)
El esquema de pala es la imagen estática `/blade.svg` (alto 240px, ancho de columna 100px) con un único punto indicador **naranja** (#FF7043 con borde #E64A19, 12px) que se posiciona verticalmente según Root distance (posición relativa = distancia / 45 m de largo fijo, limitada entre 0 y 1; top = 5% + 85% x posición) a la derecha de la pala. No muestra etiquetas SS/PS ni dos lados; el esquema se actualiza al seleccionar otro defecto.
### Req-14.9: Layout de Doble Panel
Panel izquierdo (tabla) 70% (flex 0 0 70%) y panel derecho 30% (flex 0 0 30%), ambos con scroll vertical independiente. El panel derecho solo se renderiza si hay defectos (no hay animación CSS de apertura/cierre; aparece/desaparece sin transición). Cuando no hay defectos, el panel izquierdo ocupa 100% y se muestra el estado vacío "No se encontraron defectos" con la descripción "Aún no se han registrado defectos." o "Intenta ajustar tu búsqueda para encontrar defectos.".
### Req-14.10: Comportamiento de Selección de Fila
Clic en una fila la selecciona (fondo rgba(25,118,210,0.08)) y actualiza el panel derecho sin recargar; solo una fila activa. Se autoselecciona la primera fila cuando no hay selección o el defecto seleccionado ya no está en la página visible (p. ej. al cambiar de página, buscar u ordenar). El zoom se reinicia a 1.00 al cambiar de defecto.
### Req-14.11: Zoom de Imagen Interactivo
Zoom con botones "+" y "-" (paso 0.25, rango x0.50 a x4.00) en la esquina inferior derecha bajo la imagen, con indicador "x1.00", "x1.25", etc. La rueda del mouse sobre la imagen también hace zoom (rueda arriba = acercar, abajo = alejar). La escala se aplica con transform scale (transición 0.2s) y también escala la anotación.
### Req-14.12: Búsqueda y Filtrado
La barra de búsqueda compartida ("Buscar y filtrar", debounce 300 ms) filtra los defectos en el cliente por coincidencia de texto en **activo (parque), turbina, modelo y tipo** (no en todos los campos visibles). Resetea a la página 1. Los filtros se reflejan en la exportación (solo el texto de búsqueda).
### Req-14.13: Especificación Visual
Especificación visual vigente: **Tabla** con fondo blanco (neutral-0), texto #1F2937 de 11px y cabeceras #4B5563 sobre neutral-50 (NO fondo azul marino #0A1929). **Panel derecho**: fondo blanco, texto #212121/#424242. **Botón Exportar Lista**: fondo #5A8F5A (no #27AE60), texto blanco, icono de descarga, radio var(--radius-md). **Badge de categoría**: radio 4px, texto blanco centrado; 1 #22C55E, 2 #6B7280, 3 #F2994A, 4 #E06300, 5+ #DC2626. **Columna Acción**: badge de color relleno con icono de llave (alta #D35400, media #E88B00, baja #27AE60), no barra vertical. **Switch de estado**: gris #BDBDBD apagado, verde #27AE60 encendido. **Esquema de pala**: imagen /blade.svg con punto naranja #FF7043 (no amarillo).
### Req-14.14: Edición y eliminación de defecto
El panel de detalle incluye un icono de lápiz que abre el formulario de edición (`DefectEditForm`) para modificar tipo, categoría, distancia a raíz, cara, nota, causa raíz y siguiente paso. Desde el formulario se puede **Cerrar** (agrega el comentario automático 'Defecto cerrado') o **Eliminar** el defecto; tras eliminar, se deselecciona. La imagen sigue visible bajo el formulario.
### Req-14.15: Imagen a pantalla completa
Sobre el visor de imagen hay un icono de pantalla completa (color #5A8F5A) que abre la imagen original del defecto en una nueva pestaña del navegador.
### Req-14.16: Acción recomendada por defecto
Si el defecto no tiene `action_text`, se asigna según la categoría: >=4 'Repair' (urgencia alta), 3 'Monitor closely' (media), <=2 'Monitor' (baja).
### Req-14.17: Estados vacío y de carga de Defectos
Mientras carga la tabla de defectos se muestran filas Skeleton de 36px (tantas como filas por página). Sin defectos se muestra el estado vacío 'No se encontraron defectos'.
### Req-14.18: Comparar defecto
El botón Comparar abre `/compare` en una pestaña nueva con los parámetros del defecto (imagen, tipo, severidad, distancia, cara, pala, bladeId, inspectionId) para compararlo con otras inspecciones.
---

## 15. Módulo de Ficha del Parque Eólico (Asset Detail View)

### Req-15.1: Vista General de la Ficha del Parque
La vista de detalle del parque (`/assets-wind/:id`) se divide en dos columnas: izquierda (~35 %, `minWidth 300px`) con detalles técnicos, tabla de subactivos y buzón de documentos; derecha (resto) con el panel de campañas. El encabezado muestra el nombre del parque y dos pestañas: **General** y **Defects**. La pestaña **Defects** NO redirige: muestra en la misma página la tabla de defectos del parque (`DefectsWindFarmTab`) con una barra superior con el botón verde "Exportar lista" que descarga un CSV (`defects-<parque>.csv`). La pantalla de detalle de turbina (`/assets-wind/:windFarmId/subasset/:turbineId`) tiene la misma estructura de dos columnas y las mismas pestañas General/Defects, con breadcrumb `Parque > Turbina` (el parque es un enlace a `/assets-wind/:windFarmId`).
### Req-15.2: Bloque de Detalles Técnicos
Bloque "Details" (columna izquierda) con: **Oldest inspection** (mínimo de `inspection.created_at`, deduplicando inspecciones vinculadas por `blade_id` y por `turbine_id` directo), **Total power** (suma de `turbine.power_kw`, en kW), **Powering date** (`wind_farm.powering_date`) y **Number of sub-assets** (cantidad de turbinas del parque). El botón **"Plan a New Inspection"** (color verde corporativo `#5A8F5A`, no azul) navega a `/inspections/new?windFarm=<id>` y se oculta para el rol `supervisor`.
### Req-15.3: Tabla de Subactivos (Turbinas)
Tabla paginada de subactivos con columnas: **Name**, **Model**, **Last Inspection** (fecha máxima de `created_at` de las inspecciones de la turbina), **Powering Date** (`turbine.powering_date`) y **# Inspections** (cantidad de inspecciones únicas de la turbina, contando las vinculadas por `blade_id` y por `turbine_id` directo, sin duplicados). Todas las columnas son ordenables (clic en el encabezado, icono de flecha); orden inicial por Name ascendente (numeric). Paginación con opciones de filas por página 5, 10, 25 y 100 (por defecto 10). Un clic en una fila navega a `/assets-wind/:windFarmId/subasset/:turbineId` (SubassetDetail). Las columnas Powering Date y # Inspections ya están implementadas; Powering Date muestra "—" si la turbina no tiene fecha.
### Req-15.4: Modal de Números de Serie de Turbinas
El botón **"Turbines Serial Numbers"** (variante secundaria) debajo de la tabla de subactivos abre un modal con una tabla editable: **Name** (solo lectura), **Turbine**, **Blade A**, **Blade B**, **Blade C**, **Tower** (inputs de texto) y **Anticlockwise** (checkbox). Botones **Cancel** y **Update**; Update guarda `turbine.serial_number`, `turbine.tower_serial_number`, `turbine.anticlockwise` y `blade.serial_number` por posición 1/2/3 y cierra el modal con un toast. El modal no aplica comprobación de rol en el cliente; la restricción de escritura depende solo de las políticas RLS de la base de datos.
### Req-15.5: Dropbox de Documentos del Parque
Sección **"Buzón de documentos"** (en inglés "Documents dropbox") con el texto descriptivo "Ten todos tus documentos clave aquí. Contrato de servicio maestro, auditoría inicial del activo, contratos de seguro, ...". Botón **"Agregar Documento"** (verde `#5A8F5A`, icono de archivo) que acepta PDF, DOCX, XLSX, PNG, JPG/JPEG (`accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg"`, y valida el MIME en el cliente). Los archivos se guardan en el bucket privado `asset-documents` y se registran en la tabla `asset_document` asociados al **parque eólico** (`wind_farm_id`). La lista permite descargar (URL firmada) y eliminar con confirmación. El componente `DocumentDropbox` se monta tanto en la ficha del parque (columna izquierda, bajo la tabla de subactivos) como en la ficha de la turbina (SubassetDetail, columna izquierda, bajo el bloque Details); en ambas muestra los documentos del mismo parque (se pasa `windFarmId`, no `turbineId`). Subir y eliminar documentos está permitido a todos los roles excepto `supervisor`; en la ficha del parque, además, el componente completo se oculta para `supervisor`.
### Req-15.6: Panel de Campañas de Inspección (Columna Derecha)
Encabezado "Campaigns" (`campaigns.title`). Ya NO existe el botón global "Manage Campaigns": la gestión se hace por campaña desde el menú "..." de cada fila. Cada campaña es un acordeón con su nombre, un distintivo de tipo (Inspección azul `#DBEAFE`, Reparación ámbar `#FEF3C7`, Limpieza y Certificación verde `#DCFCE7`) y un botón **"View Results"** (verde `#5A8F5A`) que navega a `/campaigns/:id/results`. En campañas de certificación de polipastos el botón es "Abrir campaña" y navega a `/hoist-certification/campaign/:id`. El menú "..." ofrece **Editar campaña** (abre `EditCampaignModal`) y **Eliminar** (confirmación del navegador); sólo se muestra si el usuario no es `supervisor`. Las opciones renombrar y duplicar del texto original NO existen como acciones separadas: renombrar se hace dentro del modal de edición; duplicar no está implementado.
### Req-15.6b: Pestañas por tipo de campaña
El panel de campañas se divide en cuatro pestañas con contador: **Inspección**, **Reparación**, **Limpieza** y **Certificación de polipastos**. Cada fila lleva un distintivo del tipo. La pestaña Certificación lista las campañas padre (`hoist_certification_group`) y las de turbina sin padre (`hoist_certification` sin `parent_campaign_id`). Botones de creación (visibles sólo si `canCreate`: roles distintos de `supervisor` y `client`): "Nueva campaña de inspección" (navega a `/inspections/new?windFarm=<id>`), "Nueva campaña de reparación" (modal `NewRepairCampaignModal`), "Nueva campaña de limpieza" (`NewCleaningCampaignModal`) y "Nueva campaña de certificación" (`NewHoistCertificationModal`). Un administrador puede borrar el parque completo con confirmación (`DeleteWindFarmDialog`, error 42501 → "sólo admin").
### Req-15.7: Tabla de Inspecciones por Campaña (Expandida)
Tabla interna de campañas de inspección con columnas: **Inspection Date**, **Subasset name** (texto; la fila completa es el enlace), **Status**, **Type**, **Photos uploaded**, **Viewed %**, **Defects**, **Notes** y **PDF report**. Un clic en la fila navega al flujo de inspección: `/inspections/:id/workflow?step=4` si el estado es `completed`/`approved` o la etapa es `report`; en otro caso `?step=1` (inspect/planned), `?step=2` (annotate) o `?step=3` (analyze). Badges de **Status** (por `stage`): Report verde (`#DEF7EC`/`#03543F`), **Analyze rojo (`#FEE2E2` fondo, `#991B1B` texto)**, Annotate violeta (`#EDE9FE`/`#5B21B6`), Inspect azul (`#DBEAFE`/`#1E40AF`), Planned amarillo (`#FEF9C3`/`#854D0E`); el valor Pending del texto original ya no existe. **Photos uploaded** muestra el conteo real de filas de `inspection_photo` agrupadas por campaña/pala/turbina (fallback a `inspection.photos_count`). **Viewed %** = `viewed_percent`. **Defects** = cantidad de filas `defect` de la inspección. El botón PDF sólo aparece si la etapa es `report`, el estado `completed`/`approved` o existe `reportStoragePath`, y genera y descarga el informe (`generateAndDownloadReport`); no aplica validación de permisos en el cliente. La tabla no es ordenable; el orden es por `created_at` descendente (servicio). Para campañas de reparación, limpieza y certificación la tabla expandida muestra columnas propias (turbina, estado, fotos, defectos/selección/zonas/checks).
### Req-15.8: Modal de Creación/Gestión de Campañas
La edición de campaña se abre desde "Editar campaña" del menú "..." de cada campaña (`EditCampaignModal`), no desde un botón global. El modal tiene el campo **Name** (máx. 30 caracteres, obligatorio) y una tabla de las inspecciones del parque con checkbox de selección múltiple y las columnas **Inspection Date**, **Subasset**, **Status**, **Notes** y **Campaign** (campaña actual o "—"). Al guardar: renombra si cambió el nombre, asigna las inspecciones marcadas y desasigna las desmarcadas. Botones **Cancelar** y **Guardar**. En este modal el badge de estado `analyze` es amarillo (`#FEF3C7`/`#92400E`), distinto del rojo de la tabla de campañas. La creación de una campaña de inspección ocurre desde el formulario de nueva inspección (`/inspections/new?windFarm=<id>`), no desde este modal.
### Req-15.9: Responsividad y Permisos
Diseño responsive: las columnas usan las clases `wind-farm-detail-content`, `wind-farm-detail-left` y `wind-farm-detail-right`, y las tablas internas se envuelven en `responsive-table-wrapper` (scroll horizontal). Permisos reales por rol en la ficha: el rol `supervisor` no ve "Plan a New Inspection", ni el buzón de documentos en la ficha del parque, ni las opciones de editar/eliminar campaña; los roles `supervisor` y `client` no ven los botones de creación de campañas. Los botones de PDF y "View Results" no validan el rol en el cliente; la lectura se controla por las políticas RLS de base de datos. Sustituir el texto "sólo inspector, supervisor o admin" y "edición de notas" por esta descripción (la edición de notas ya no está en la ficha).
### Req-15.10: Datos de Campaña — Modelo de Datos
Entidad **Campaign** (tabla `campaign`): `id UUID PK`, `name TEXT NOT NULL`, `wind_farm_id UUID NOT NULL FK → wind_farm ON DELETE CASCADE`, `created_by UUID FK → profiles`, `created_at`, `updated_at` (trigger `set_campaign_updated_at`), y las columnas añadidas posteriormente `type` (`inspection`, `repair`, `cleaning`, `hoist_certification`, `hoist_certification_group`; restricción `campaign_type_check`), `status` (restricción `campaign_status_check`, valor inicial `awaiting_photos`; estados `repair_*`, `cleaning_*`, `hoist_*`), `turbine_id` y `parent_campaign_id` (campañas de certificación hijas de un grupo). La inspección referencia la campaña con `inspection.campaign_id` (ON DELETE SET NULL). Políticas RLS: lectura para todo usuario autenticado; escritura (WITH CHECK) sólo `supervisor`/`admin`. Se pueden crear, renombrar y eliminar; no hay duplicar.
### Req-15.11: Números de Serie — Modelo de Datos
- Se requieren campos adicionales en las tablas existentes:
  - **turbine:** `serial_number TEXT`, `anticlockwise BOOLEAN DEFAULT FALSE`.
  - **blade:** `serial_number TEXT`.
  - Nuevo campo en turbine: `tower_serial_number TEXT`.
- Los números de serie son opcionales y editables desde el modal de Req-15.4.


### Req-15.12: Ficha de la Turbina (SubassetDetail)
- La ruta `/assets-wind/:windFarmId/subasset/:turbineId` muestra la ficha de una turbina con breadcrumb `[Parque] > [Turbina]` (el parque enlaza a `/assets-wind/:windFarmId`) y las pestañas **General** y **Defects**.
- Columna izquierda: bloque "Details" con modelo, última inspección, fecha de puesta en marcha (`turbine.powering_date`), potencia (`turbine.power_kw`) y número de inspecciones; botón "Planificar inspección" (oculto para `supervisor`) que navega a `/inspections/new?windFarm=<id>`; y el buzón de documentos (`DocumentDropbox`) del parque.
- Columna derecha: tabla paginada de inspecciones de la turbina (5, 10, 25 o 100 filas; por defecto 5) con las columnas Inspection Date, Subasset name, Status, Type, Photos uploaded, Viewed %, Defects, Notes y PDF report. Ordenable por todas las columnas salvo PDF; orden inicial por fecha descendente. Un clic en la fila navega a `/inspections/:id/workflow?step=N` según la etapa (4 si está completada/aprobada/en reporte). El botón PDF sólo aparece si el estado es `completed` o `approved`. (Pendiente: el botón no tiene acción asociada en esta pantalla.)
- La pestaña Defects lista los defectos de la turbina con sus imágenes cargadas de forma asíncrona (`useTurbineDefects` + `useDefectImages`).
### Req-15.13: Redirección de la ruta antigua de turbina
- La ruta `/assets-wind/:windFarmId/turbine/:turbineId` es un componente `TurbineRedirect`: si recibe el parámetro `inspectionId` redirige (replace) a `/inspections/:inspectionId/workflow?step=4`; si no, redirige a `/assets-wind/:windFarmId/subasset/:turbineId`. La pantalla standalone de TurbineDetail ya no se expone por ruta propia; TurbineDetail se muestra embebido como paso 4 del flujo de inspección.
### Req-15.14: Colores de estado de inspección
- El badge de estado se calcula a partir de `inspection.stage` (o `report` si el estado es `completed`/`approved`, o `planned` por defecto): Report verde (`#DEF7EC` / `#03543F`), **Analyze rojo (`#FEE2E2` / `#991B1B`)**, Annotate violeta (`#EDE9FE` / `#5B21B6`), Inspect azul (`#DBEAFE` / `#1E40AF`), Planned amarillo (`#FEF9C3` / `#854D0E`).
- Inconsistencia a corregir en código: SubassetDetail.tsx:92 y EditCampaignModal.tsx:123 usan todavía Analyze amarillo (`#FEF3C7` / `#92400E`); sólo CampaignAccordion.tsx:66 usa el rojo. Si el requisito es "Analyze en rojo en toda la aplicación", debe unificarse.
### Req-15.15: Carga de datos de la ficha (doble ruta de inspecciones)
- Toda consulta que cuente o liste inspecciones por turbina (Oldest inspection, # Inspections, Last Inspection, conteo del dashboard) debe combinar las dos relaciones posibles: `inspection.blade_id → blade.turbine_id` e `inspection.turbine_id` directo (`inspection_turbine_id_fkey`), deduplicando por `inspection.id`.
---

## 16B. Reporte Global de Campaña (Campaign Results View)

### Req-16B.1: Vista General del Reporte de Campaña
Al pulsar "View Results" se abre `/campaigns/:id/results`. Breadcrumb: `[Nombre del parque (enlace a /assets-wind/:id)] > [Nombre de la campaña]` (sin el texto "Global report of campaign"). Subtítulo: "Campaign of [fecha]". Disposición en dos columnas: **izquierda** con el mapa interactivo arriba y debajo los dos gráficos de barras apiladas lado a lado; **derecha** con la barra de resumen de categorías, el listado de turbinas (acordeón) y la galería de defectos por categoría. Si la campaña no tiene inspecciones se muestra un aviso con enlace al parque. Si no existe, "campaña no encontrada".
### Req-16B.2: Resumen de Defectos por Categoría (Header)
- Barra horizontal con badges numéricos para cada categoría de severidad:
  - **Cat 5:** Número de defectos categoría 5 (badge rojo/crítico).
  - **Cat 4:** Número de defectos categoría 4 (badge naranja).
  - **Cat 3:** Número de defectos categoría 3 (badge amarillo).
  - **Cat 2:** Número de defectos categoría 2 (badge azul).
  - **Cat 1:** Número de defectos categoría 1 (badge verde/gris).
- Panel lateral derecho verde mostrando:
  - `[X] resolved` — cantidad de defectos marcados como resueltos.
  - `[Y] defects` — total de defectos en la campaña.

### Req-16B.3: Listado de Turbinas con Resumen
Lista colapsable de turbinas (`TurbineResultAccordion`) con: checkbox de selección, nombre, badges de categoría Cat5-Cat1, indicador "X / Y resolved" y tres iconos de acción: **Descargar PDF** (genera el informe de la inspección de la turbina), **Descargar XLSX** (defectos de esa turbina; sustituye al icono "Copiar" del texto original) y **Abrir inspección** (abre `/inspections/:id/workflow?step=4` en una pestaña nueva, sustituye a "Abrir en nueva pestaña" genérico). Al expandir se muestra el desglose por pala (`Blade 1/2/3`, con las posiciones numéricas, no letras) con badges por categoría y "X / Y resolved". La turbina seleccionada se resalta con borde izquierdo naranja `#FF5500`.
### Req-16B.4: Mapa Interactivo de Turbinas
Mapa interactivo OpenLayers (`CampaignMap`) con capas conmutables **Satélite** (por defecto, Esri World Imagery), **Calle** (OSM) e **Híbrido**, marcadores de turbina (verde `#4CAF50`, naranja `#FF5500` si están seleccionadas, con etiqueta con el nombre), control de zoom (+/-) abajo a la derecha y casilla **"Select all"** sobre el mapa. Un clic en un marcador alterna la selección de la turbina y filtra los gráficos, el resumen y la galería. NO hay líneas de ruta de vuelo del dron ni control de pantalla completa.
### Req-16B.5: Gráficos Estadísticos
- **Turbine defect category repartition:** Gráfico de barras apiladas (stacked bar chart) que muestra la distribución de categorías de defectos por turbina. Colores: rojo (Cat5), naranja (Cat4), amarillo (Cat3), verde/teal (Cat2), gris (Cat1).
- **Turbine defect type repartition:** Gráfico de barras apiladas por tipo de defecto (LE Erosion, Vortex Missing, Paint Damages, etc.) por turbina.
- Ambos gráficos comparten el eje X (nombres de turbinas: WT01, WT03, WT05, WT07).

### Req-16B.6: Galería de Imágenes por Categoría
Galería agrupada por categoría (Category 5 a 1, sólo las que tienen defectos) con título coloreado (`CATEGORY_COLORS`), línea separadora y contador. Cada miniatura es un enlace que abre en una pestaña nueva `/inspections/:inspectionId/workflow?step=4&tab=details&defectId=<id>` (no hay lightbox con navegación). Superposición con turbina, pala, tipo, dimensiones y distancia. Se filtra por las turbinas seleccionadas y muestra un banner informativo cuando hay selección.
### Req-16B.7: Acciones de Exportación y Compartir
Esquina superior derecha de la barra: botón verde **"Exportar XLSX para todas las turbinas"** (`button.exportXlsx`, genera `Defects-<parque>-<campaña>.xlsx` con `generateDefectsXLSX`; exporta sólo las turbinas seleccionadas si hay selección) y botón **"Share"**, que abre un `SharePopover` ("Share results page"): se añaden correos y se genera un token UUID, que se guarda como fila de la tabla `report` (`type='consolidated'`, `filename='share:campaign-<id>'`, `storage_path=<token>`); "Copiar enlace" copia `/shared/<windFarmId>/<turbineId>?token=<token>&campaignId=<id>` (usa la primera turbina de la campaña) y al quitar el último correo se inserta una fila de revocación `revoked-all:<shareKey>`. La exportación CSV ya no existe en esta pantalla (es XLSX).
### Req-16B.8: Compartir resultados por enlace público con token
- La ruta pública `/shared/:windFarmId/:turbineId?token=<uuid>[&campaignId=<id>]` (fuera de las rutas autenticadas) muestra los resultados de una turbina en modo sólo lectura (`<TurbineDetail shared />`) con barra superior con el logotipo CORE Insight y el título "Resultados compartidos".
- Validación: se busca en `report` una fila con `storage_path = token`, `type = 'consolidated'` y `filename LIKE 'share:%'`; el enlace es válido si no existe una fila `revoked-all:<shareKey>` con `generated_at` posterior. Sin token, con token inexistente o revocado se muestra "Enlace caducado". Si faltan `windFarmId` o `turbineId`, "Enlace no válido".
- Generación y revocación desde el popover "Share results page": añadir un correo crea el token si no existe; eliminar el último correo inserta la revocación. La lista de correos se guarda sólo en `localStorage` (`share-emails-<shareKey>`) y no se envía ningún correo.
- RIESGO DE SEGURIDAD a documentar/corregir: SharedResults inicia sesión automáticamente con credenciales fijas incrustadas en el código (`admin@windfarm.dev`) cuando no hay sesión; esto otorga permisos de administrador al visitante anónimo y debería sustituirse por acceso con un token de sólo lectura en el servidor. El token se almacena en la tabla `report` con un `reference_id` arbitrario (la primera inspección visible).
### Req-16B.9: Comparador de defectos
- La ruta pública `/compare` (`ComparePage`) abre `DefectCompareViewer` en una pestaña nueva a partir de parámetros de URL (`image`, `date`, `type`, `severity`, `distance`, `side`, `blade`, `bladeId`, `inspectionId` y la anotación `ax`, `ay`, `aw`, `ah`, `aa`). Permite comparar la imagen del defecto actual con las de inspecciones anteriores de la misma pala; el botón cierra la pestaña (`window.close()`). Se abre con la utilidad `openCompare(...)` desde TurbineDetail/DefectImageViewer.
### Req-16B.10: Exportaciones en la vista de campaña y de turbina
- Campaña: "Exportar XLSX para todas las turbinas" (`generateDefectsXLSX`, respeta la selección de turbinas); por turbina, iconos PDF (informe de la inspección más reciente de la turbina, `generateAndDownloadReport`) y XLSX.
- Ficha del parque, pestaña Defects: "Exportar lista" descarga CSV con columnas Turbine, Model, Type, Width, Height, Category, Action, Urgency, Blade Position, Side, Root Distance, Resolved.
- Tabla de inspecciones por campaña: botón PDF por inspección.
- Exportaciones avanzadas del paso 4 (`ExportPanel`, usado por TurbineDetail): generación de PDF con jsPDF + autotable (colores por categoría de severidad).
---

## 17. Inspección Detallada — Flujo de 4 Pasos (Inspection Workflow)

### Req-17.1: Navegación por Pasos (Stepper)
La vista de inspección detallada vive en `/inspections/:id/workflow?step=N` (N = 1..4) y presenta una barra superior con cuatro botones de paso: **1. INSPECT**, **2. ANNOTATE**, **3. ANALYZE**, **4. RESULTS** (en español: INSPECCIONAR, ANOTAR, ANALIZAR, RESULTADOS). El paso 4 renderiza la pantalla `TurbineDetail` embebida (props `embedded`, `embeddedTurbineId`, `embeddedInspectionId`, `embeddedCampaignId`); no existe ruta independiente de turbina: `/assets-wind/:windFarmId/turbine/:turbineId` es un redirect (`TurbineRedirect`) a `/inspections/:inspectionId/workflow?step=4` si trae `?inspectionId=`, o a `/assets-wind/:windFarmId/subasset/:turbineId` si no lo trae. Breadcrumb: `[Parque] > [Turbina] > [Fecha]`; el parque enlaza a `/assets-wind/:windFarmId`, la turbina enlaza a `/assets-wind/:windFarmId/subasset/:turbineId` (página SubassetDetail con la tabla de inspecciones, no el paso 4) y la fecha es texto (`completed_at` o `scheduled_date`). El paso activo se muestra con borde negro redondeado y texto en negrita; los demás pasos con texto gris sin fondo. Todos los pasos son siempre clickeables (no hay bloqueo de pasos futuros ni checkmarks); el paso se guarda en el query param `step`. Si la URL no trae `step`, se detecta por `inspection.stage`: planned/inspect→1, annotate→2, analyze→3, report→4. A la derecha hay un botón EN/ES que cambia el idioma. La selección de foto y pala del paso 2 se conserva al cambiar de paso (estado en InspectionWorkflow y sessionStorage `wf-thumb-<id>` / `wf-blade-<id>`).
### Req-17.2: Paso 1 — INSPECT (Detalles de la Inspección)
**Panel izquierdo "Detalles de la inspección"** (tabla de solo lectura): Asset (parque), Inspection type (valor crudo de `inspection_type`, ej. `blades`), Turbine (nombre de la turbina, texto; no hay selector desplegable), Model (`turbine.model`), Date (`scheduled_date`, solo lectura, formato según idioma, sin lápiz), Notes (editable con lápiz y botón OK salvo rol `supervisor`; **el guardado no está implementado**: `handleSaveNotes` solo cierra la edición y deja un TODO), Legislation (texto rojo `#d32f2f`: "Verifique la legislación local antes de su vuelo" / "Please check local legislation before your flight"), Status (valor de `inspection.stage`, texto verde). **Se elimina** el campo Weather de este paso. **Tarjeta Documents:** muestra un texto placeholder y un botón "Add document" (verde `#5A8F5A`, oculto para supervisor) sin funcionalidad; no usa el componente DocumentDropbox. **Mapa de ubicación:** mapa OpenLayers con imagen satelital Esri World Imagery por defecto, botón para alternar con mapa de calles OSM, marcador circular verde `#5A8F5A` con ícono de turbina, zoom y escala; las coordenadas salen de `turbine.latitude/longitude` y, si faltan, se usa por defecto lon -0.889, lat 41.649. **Panel derecho:** barra de progreso con dos checkpoints: el primero "Complete" si `photos_count > 0`, el segundo "Complete" si no hay fotos pendientes y `photos_count > 0` (si no, "Pending"). Tabla **Acquisition:** Date and time (`scheduled_date` + hora fija "19:22", dato simulado), Photos (`photos_count`), Tagged photos (calculado como `photos_count × viewed_percent`; no es el conteo real de fotos marcadas), Inspection duration (estimada `photos_count / 35` minutos), RTK Status (texto fijo "Fijo (100%)"). Tabla **Photo upload:** Uploaded photos (`photos_count` y porcentaje 100% o 0%), Pending photos (siempre 0).
### Req-17.3: Paso 2 — ANNOTATE (Visor y Anotación de Imágenes)
**Panel izquierdo (barra lateral):** (1) interruptor "Fast forward mode"; con él activo, los botones anterior/siguiente saltan 3 fotos (una fila del grid de miniaturas) en vez de 1, con navegación circular; (2) "Review progress: X%" con barra, calculado como fotos vistas (`is_viewed`) / total de fotos, y al abrir una foto se marca como vista en la base de datos (`useMarkPhotoViewed`); (3) filtros múltiples (toggle, no tabs excluyentes) de pala A / B / C y de cara SS / PS / LE / TE, con siluetas SVG de pala; (4) tres botones de filtro por estado con contador: **SIN VER / UNSEEN** (gris `#9E9E9E`; fotos sin anotación ni marca), **MARCADO / TAGGED** (amarillo `#FFEB3B`; fotos con bandera) y **ANOT. / ANNOTS** (rojo `#F44336`; fotos con anotaciones); pulsar el mismo botón de nuevo quita el filtro; (5) grid de miniaturas agrupado por pala y cara, con la foto seleccionada resaltada y marca de bandera en las miniaturas marcadas. **Panel central:** visor de imagen con: botones anterior/siguiente, botón de bandera (marcar foto como TAGGED, oculto para supervisor), selector de herramienta de dibujo (rectángulo, óvalo, lápiz; oculto para supervisor), barra de información `Blade: <A>-<serie> | Side: <cara> | Blade root distance: <n> m | Distance to blade: <n> m` con botón **Edit** (popover para cambiar pala, cara y distancia a la raíz de la foto; oculto para supervisor), controles de zoom (−, x<nivel> que restablece, +; rango x1.0 a x6.0; la rueda del ratón también hace zoom en pasos de 0.25; arrastre para desplazar con zoom), botón de vista de caras de pala (overlay SS/PS/LE/TE, ver Req-17.3c), botón de ajustes de imagen (Req-17.3c), botón rotar 90° (oculto para supervisor), botón descargar foto y botón eliminar foto (rojo `#F15959`; borra anotaciones, fila y archivos; oculto para supervisor). **No existe** el botón EXIT ni el panel Exif & metadata. **Panel derecho:** acordeón **Comparison** (lista las demás inspecciones de la misma turbina con fecha y hora y un enlace "abrir en pestaña nueva" al paso 2; los checkboxes son decorativos y no cambian lo que se ve en el visor), acordeón **Turbine information** (Model, Power, Commissioning date), acordeón **Change vertical blade** (selector A/B/C con número de serie, botón Save, modal de confirmación; se persiste en `inspection.vertical_blade` y en localStorage `vertical-blade-<inspectionId>`; oculto para supervisor) y diagrama del buje con las tres palas rotuladas según la pala vertical. Colores de acento del paso: verde `#5A8F5A`.
### Req-17.3b: Actualizaciones al paso ANNOTATE
**Actualizaciones al paso ANNOTATE (reemplaza la remisión a Req-25.2):** (1) *Tres formas de anotación:* rectángulo rotable, óvalo y lápiz. El lápiz dibuja un polígono cerrado por clics (mínimo 3 vértices) con vértices arrastrables; la tecla Escape cancela el dibujo en curso y limpia los puntos. El polígono se guarda en `annotation.note` con el prefijo `[pencil]` + JSON de vértices + `|||` + nota; el óvalo con el prefijo `[oval]`. (2) *Rotar foto:* el botón rota 90° en sentido horario cada vez (0→90→180→270) y se guarda en `inspection_photo.metadata.rotation`; la rotación se aplica en el visor, en las miniaturas del paso 3 y en el PDF. (3) *Tipos de anotación dinámicos:* el selector Type del popover de anotación lista los registros activos de la tabla `annotation_type` (`is_active = true`, ordenados por `display_order`, caché 30 min) mediante `useAnnotationTypes`; si la tabla está vacía solo ofrece "LE EROSION". (4) *Distancia a la raíz automática:* `root_distance = blade_root_distance de la foto + (y% / 100) × cobertura vertical`, con cobertura vertical = `2 × distancia_a_la_pala × tan(56.7°/2) / 6` (distancia_a_la_pala por defecto 5 m); si la foto no tiene `blade_root_distance` se usa `y% × 0.43`. Se redondea a 1 decimal. (5) *Popover de crear/editar anotación:* Type, sección colapsable "Automatic category suggestions" (texto estático de ejemplo; no consulta ninguna IA), Category 1-5, Note, y botones Cancel / Delete (solo en edición) / Save. (6) *Zoom y ajustes de imagen:* ver Req-17.3c. (7) *Cambio de etapa:* crear una anotación pasa la inspección de `planned` o `inspect` a `annotate` en cada creación (idempotente).
### Req-17.3c: Vista de caras de pala, zoom y ajustes de imagen en ANNOTATE
(a) El botón "Blade face view" abre un panel flotante blanco de 280 px sobre el visor, con la silueta `/airfoil.png` y cuatro botones SS (arriba), LE (izquierda), TE (derecha), PS (abajo). Al pulsar una cara se navega a la foto de esa cara de la misma pala que ocupa la misma posición dentro del grupo (si hay menos fotos, a la última); el botón de la cara actual se resalta en verde `#5A8F5A`; el panel no se cierra al navegar y se cierra con la X. (b) El botón "Image adjustments" abre un panel con tres sliders: Contrast (0 a 2, paso 0.1, valor inicial 1), Brightness (0 a 2, paso 0.1, inicial 1) y Saturation (0 a 10, paso 0.5, inicial 1), aplicados como filtro CSS `contrast() brightness() saturate()`, y un botón Reset que los vuelve a 1; los valores no se guardan. (c) Al cambiar de foto el zoom vuelve a x1.0 y el desplazamiento a 0.
### Req-17.4: Paso 3 — ANALYZE (Editor de Defectos)
**Panel izquierdo "Annotations":** pestañas BLADE A / B / C con badge de conteo de anotaciones pendientes; lista de anotaciones pendientes de clasificar de la campaña; botón "Guardar como defectos (N)" para confirmar en bloque todas las pendientes de la pala; mensaje "Todas las anotaciones de la Pala <X> han sido confirmadas" cuando no quedan; vista previa de la anotación o defecto seleccionado con botón "Abrir" que lleva al paso 2 en esa foto; las anotaciones se pueden arrastrar al editor. **Panel central "Defect editor":** imagen del defecto (recorte rotado según la rotación de la foto) con la distancia a la raíz (ej. "42m") y la cara superpuestas abajo; campos: Type (select alimentado por `annotation_type`), Category (botones 1-5), Root distance (m) (input numérico, paso 0.1), Blade face (select LE, SS, TE, PS), Note, Root cause, Next step (cada uno con botón × para limpiar). **No incluye** la sección "Automatic category suggestions" ni navegación `<` `>` entre imágenes del mismo defecto. Botones: Clear (limpia el formulario), ELIMINAR (texto fijo en español; borra la anotación y su defecto), Guardar como defecto (actualiza la anotación con tipo, categoría, nota, causa raíz, siguiente paso y cara; crea el registro `defect` con `description = annotationId`, `severity = categoría`, `distance_from_root`, `width_cm = round(w)`, `height_cm = round(h)`, y marca `annotation.is_defect = true`) y MARCAR COMO ANALIZADO (**elimina la anotación de la base de datos** para sacarla de la lista). Los cuatro botones de acción están deshabilitados para el rol `supervisor`. **Panel derecho "Summary and Reviews":** acordeón por pala A / B / C con el conteo de defectos confirmados; tabla con columnas #, Type, Face, Category, Root (m) (**sin columna Copy**); fila seleccionada resaltada; clic en una fila carga el defecto en el editor; caja de texto "Blade notes" por pala y caja "SubAsset notes" con el total de defectos del subasset. **Las notas de pala y de subasset solo viven en estado local: no se guardan en la base de datos.** El identificador mostrado (A1, B2...) es un contador por pala según el orden de las anotaciones, no el `defect_number` de la base de datos. Al llegar desde RESULTS con `?defectId=<annotationId>` el defecto queda preseleccionado.
### Req-17.5: Paso 4 — RESULTS (Estadísticas y Tabla de Defectos)
**Paso 4 RESULTS = `TurbineDetail` embebido** (no `ResultsStep`, que ya no se usa en ninguna pantalla). **Panel izquierdo:** diagrama `BladesDiagram` de las tres palas A, B, C con su número de serie, silueta `/blade.svg`, escala vertical en metros (`bladeLength` de la turbina, por defecto 43 m, con 9 divisiones), zoom y desplazamiento con arrastre, y leyenda de categorías. Cada defecto es un círculo numerado (22 px, opacidad 0.8) con el **color de su categoría** (Cat5 `#FF0000`, Cat4 `#FF5500`, Cat3 `#F29D00`, Cat2 `#006C7A`, Cat1 `#008F98`); el número es el orden dentro de la pala (1, 2, 3...), no el id del defecto; las caras SS y TE se dibujan en el lado izquierdo de la pala (25%) y PS y LE en el derecho (75%); el defecto seleccionado lleva un halo azul `rgb(0,166,255)`. Clic en un círculo cambia a la pestaña Details y selecciona el defecto. Tarjetas de contadores "defects" y "resolved" (el contador de resueltos sale del estado local). Sección **Conclusion** con textos fijos "Turbine (<nombre>): No conclusion." y "Blade A (<serie>): No conclusion for this blade." (no editable). Botón **Plan Next Inspection** que navega a `/inspections/new?windFarm=<windFarmId>`. Si el usuario es `client` se muestran las acciones de compartir/PDF. **Panel derecho, pestañas Statistics | Details.** *Statistics:* gráficos de dona por pala (SVG propio con 5 porciones por categoría), insignias Cat5-Cat1 con conteo, gráfico de barras Recharts por tipo de defecto, y tabla Defect overview (filas por tipo; columnas Total, Cat 5 a Cat 1; fila final de totales). *Details:* tabla con columnas Id, Type, Category (badge de color), Blade, Side, Root (m), Size (cm), Resolved (interruptor verde `#27AE60` / gris `#BDBDBD`) y Edit (oculto en vista compartida o para supervisor); los filtros son cuatro selects sobre la tabla (Type, Category, Blade, Side), no filtros por columna. Los defectos se muestran sólo si están confirmados (`is_defect`). El tamaño es `round(w) x round(h)` de la anotación (porcentaje de la imagen, no centímetros reales). **Editar** navega a `/inspections/<id>/workflow?step=3&defectId=<annotationId>`. Al seleccionar un defecto se abre un panel a la derecha (38%) con Note, Root cause, Next step, imagen con zoom y comentarios (lista + campo para agregar, tabla `annotation_comment`). **El interruptor Resolved no se persiste:** solo cambia el estado local `resolvedMap` y se pierde al recargar. Los colores de las categorías son rojo (5), naranja (4), ámbar (3) y dos teals (2 y 1), no rojo/naranja/amarillo/azul/verde.
### Req-17.6: Redirección de la ruta de turbina (reemplaza a la antigua vista independiente)
- La ruta `/assets-wind/:windFarmId/turbine/:turbineId` ya no muestra una pantalla propia. Si la URL incluye `?inspectionId=<id>`, redirige (con reemplazo del historial) a `/inspections/<id>/workflow?step=4`. Si no la incluye, redirige a `/assets-wind/:windFarmId/subasset/:turbineId`.
- El breadcrumb del workflow enlaza el nombre de la turbina a la página de detalle del subasset (`/assets-wind/:windFarmId/subasset/:turbineId`), no al paso 4.
### Req-17.7: Toolbar y roles en el workflow
- La barra superior del workflow incluye un botón EN/ES que alterna el idioma de la interfaz.
- El rol `supervisor` tiene el workflow en modo solo lectura: no ve los botones de bandera, herramientas de dibujo, Edit, rotar, eliminar foto ni Change vertical blade en ANNOTATE, ni puede guardar, eliminar ni marcar como analizado en ANALYZE, ni editar o marcar resuelto en RESULTS; tampoco ve el lápiz de notas en INSPECT.
### Req-17.8: Revisión y marcado de fotos en ANNOTATE
- Cada foto abierta en el visor se marca como vista (`is_viewed`) en `inspection_photo` y alimenta "Review progress" y el contador SIN VER.
- El botón de bandera alterna la marca TAGGED de la foto (guardada en los metadatos de la foto) y alimenta el contador MARCADO y su filtro.
- El botón de eliminar foto borra la foto, sus anotaciones y sus archivos del almacenamiento.
- Las anotaciones se cargan de todas las inspecciones de la misma campaña (`useCampaignInspectionIds`, `useMultiAnnotations`) y las fotos de la campaña completa (`useInspectionPhotos(campaignId)`).
### Req-17.9: Rol, resolución y comentarios de defectos en RESULTS
- Los comentarios de un defecto se guardan en la base de datos (`annotation_comment`) y se leen y agregan con `useAnnotationComments` / `useAddAnnotationComment`.
- **Pendiente:** el interruptor "Resolved" debe persistirse en la base de datos (hoy solo cambia el estado local `resolvedMap` y se pierde al recargar) y el contador "resolved" debe leerse de ese valor persistido.
- **Pendiente:** el tamaño de defecto debe mostrarse en centímetros reales (hoy es `round(w) x round(h)` de la anotación en % de la imagen).
- **Pendiente:** la identificación visual del defecto (A1, B2...) en ANALYZE y RESULTS debería leer `defect.defect_number` (Req-25.3) en vez de recalcular un contador por pala en el cliente.
### Req-17.10: Notas de pala y de subasset en ANALYZE (pendiente de persistencia)
- Los campos "Blade notes" (A, B, C) y "SubAsset notes" deben guardarse en la base de datos y recuperarse al reabrir el paso; hoy solo existen en estado local y se pierden al cambiar de paso.
### Req-17.11: Datos reales en INSPECT (pendiente)
- Los valores de Acquisition (fecha y hora, duración, RTK Status) y del panel de checkpoints deben provenir de los datos de la misión de la inspección, no de valores fijos ("19:22", `photos/35`, "Fijo (100%)"). "Tagged photos" debe contar las fotos realmente marcadas.
- El campo Notes debe guardarse en `inspection.notes` (hoy hay un TODO sin implementar).
- La tarjeta "Documents" debe usar el mismo componente de documentos que Req-15.5 (DocumentDropbox) en lugar de un placeholder.
### Req-17.12: Colores de estado y categoría (referencia de diseño vigente)
- El color de acento del workflow y de Nueva inspección es el verde `#5A8F5A` (no el azul `#00A3E0` del documento original). Categorías de defecto: Cat5 `#FF0000`, Cat4 `#FF5500`, Cat3 `#F29D00`, Cat2 `#006C7A`, Cat1 `#008F98`. Estado de foto en ANNOTATE: SIN VER `#9E9E9E`, MARCADO `#FFEB3B`, ANOT. `#F44336`.
---

## 18. Módulo de Planificación y Registro de Nueva Inspección (RF-002)

### Req-18.1: Descripción General
El sistema permite crear una campaña de inspección para un parque eólico en `/inspections/new` (pantalla "Crear nueva inspección"). El formulario recoge asset, tipo, método, fecha, nombre de campaña y notas; permite elegir las turbinas que se inspeccionarán y muestra un mapa meteorológico Windy. Layout de 3 columnas en una grilla `1fr 1.4fr 1.6fr`: formulario (izquierda), tabla de subactivos con botón CREAR (centro) y mapa meteorológico (derecha). La pantalla también se abre con `?windFarm=<id>` desde la ficha del parque, el detalle de turbina, las campañas y el paso RESULTS ("Plan Next Inspection"). **No hay envío de notificaciones por correo ni toggle de suscripción.**
---

### Req-18.2: Formulario de Configuración de la Inspección (Panel Izquierdo)

#### Req-18.2.1: Selector de Activo (Asset)
**Asset:** selector desplegable nativo (`<select>`) con todos los parques ordenados por nombre. Valor inicial: el parque indicado en `?windFarm=<id>`; si no hay parámetro, el **primer parque de la lista**. No hay búsqueda por texto. Al cambiar de parque se vacía la selección de turbinas, se limpian los errores, y se recargan la tabla de subactivos y las coordenadas del mapa meteorológico.
#### Req-18.2.2: Selector de Tipo (Type)
**Tipo:** control segmentado con `PALAS` / `BLADES` y `TORRE` / `TOWER` (según idioma); valor por defecto `blades`. La opción activa se muestra con fondo verde `#5A8F5A` y texto blanco; la inactiva con fondo gris claro (`--color-neutral-50`) y texto gris oscuro.
#### Req-18.2.3: Selector de Método (Method)
**Método:** control segmentado con `CORE Insight` (valor interno `skyvisor`) y `External >` / `Externo >` (valor `external`); valor por defecto `skyvisor`; mismo estilo verde `#5A8F5A` que Tipo. **El método elegido se valida pero no se guarda:** el servicio no lo incluye en el INSERT de la inspección ni de la campaña, por lo que no queda registrado.
#### Req-18.2.4: Selector de Fecha de Inspección (Inspection Date)
**Fecha de inspección:** campo `<input type="date">` nativo con botón de calendario; el valor se maneja en formato ISO `YYYY-MM-DD` y el navegador lo muestra según su configuración regional (no se fuerza `DD/MM/YYYY`). Valor por defecto: la fecha actual calculada con `new Date().toISOString().split('T')[0]`, es decir **en UTC** (en Chile, a partir de las 20:00-21:00 hora local el valor sugerido ya es el día siguiente). Obligatorio (`required`).
#### Req-18.2.5: Nombre de la Campaña (Campaign name)
**Nombre de campaña:** campo de texto obligatorio (marcado con *). Valor por defecto: mes y año actuales **siempre en inglés** (`toLocaleString('en', {month:'long', year:'numeric'})`, ej. "December 2026"), editable. Validación con Zod: `min(1, 'Campaign name is required')`; el mensaje de error se muestra bajo el campo (`role="alert"`) y el borde se pone rojo; además, el botón CREAR se deshabilita mientras el nombre (sin espacios) esté vacío.
#### Req-18.2.6: Notas (Notes)
- **Tipo de componente:** Área de texto multilínea (*Text Area*) opcional.
- Sirve para observaciones del planificador o piloto.
- Sin límite estricto de caracteres, pero con scroll interno si el contenido excede el alto visible.

#### Req-18.2.7: Notificaciones por Correo (Toggle) (ELIMINADO)
Requisito eliminado. El formulario no tiene interruptor de notificaciones por correo y la creación de la campaña no envía correos. (Si se desea implementar, véase el requisito nuevo Req-18.8.)
---

### Req-18.3: Tabla de Selección de Subactivos (Columna Central)

#### Req-18.3.1: Cabecera con Selección Múltiple
- **Master Checkbox:** Permite marcar o desmarcar todas las turbinas de la lista de un solo clic.
- Estado visual: checked (azul con checkmark blanco), unchecked (borde gris), indeterminate (cuando solo algunas están seleccionadas).

#### Req-18.3.2: Listado de Turbinas
La tabla lista las turbinas del parque (`turbine` filtradas por `wind_farm_id`, orden por nombre) con las columnas: casilla de selección, ícono de turbina, Name, Model (o "—"), Last inspection y Last defects detected. **Last inspection** = tiempo transcurrido desde la inspección más reciente (por `created_at`) en el formato "today", "N days" (menos de 30 días) o "N months" (en inglés fijo; "—" si no hay). **Last defects detected** = número de registros `defect` de esa inspección más reciente, calculado a través de las palas de la turbina (las inspecciones asociadas directamente por `turbine_id` con `blade_id = null`, que es como las crea este formulario, no se cuentan). La fila completa es clickeable. Al cargar las turbinas se **seleccionan todas**; también se vuelven a seleccionar todas cada vez que se recarga la lista. Estado vacío: "No hay turbinas disponibles para este parque." Durante la carga se muestran 7 filas esqueleto.
---

### Req-18.4: Integración de Mapa y Clima en Tiempo Real (Panel Derecho)

#### Req-18.4.1: Widget Meteorológico (Iframe)
**Mapa meteorológico (Windy):** iframe `https://embed.windy.com/embed.html` con parámetros `overlay=wind`, `product=ecmwf`, `zoom=10`, `level=surface`, `metricWind=m/s`, `metricTemp=°C`, `metricRain=mm`, `calendar=now`, `detail=true`, `message=true`, centrado en `lat/lon` del parque (columnas `wind_farm.latitude` y `wind_farm.longitude`) y con el marcador/detalle en las mismas coordenadas. Se recalcula al cambiar de parque. Si el parque no tiene coordenadas se muestra "Seleccione un parque para ver el pronóstico meteorológico"; mientras cargan, un esqueleto. Contenedor con borde redondeado y alto mínimo de 500 px. No hay coordenadas por defecto específicas de un parque.
#### Req-18.4.2: Tabla de Pronósticos
**Pronóstico:** no existe una tabla de pronóstico propia. El pronóstico por hora y por días (temperatura, lluvia, viento, rachas, dirección) lo muestra el propio widget de Windy (parámetro `detail=true`) dentro del iframe; la aplicación no controla su contenido ni sus códigos de color.
---

### Req-18.5: Acciones del Formulario

#### Req-18.5.1: Botón "CREATE"
**Botón CREAR / CREATE** (texto "CREAR" en español, "CREATE" en inglés), en mayúsculas, esquina inferior derecha de la columna central, fondo verde `#5A8F5A` cuando está habilitado (deshabilitado con opacidad reducida). Validación: nombre de campaña no vacío y al menos una turbina seleccionada (el botón se deshabilita) y, al enviar, validación Zod completa (parque UUID válido, tipo, método, fecha, turbinas). Acción: (1) crea una fila en `campaign` con `name`, `wind_farm_id`, `type='inspection'`, `created_by`; (2) por cada turbina seleccionada crea **una** inspección (cubre las tres palas) con `turbine_id`, `blade_id = null`, `inspector_id` = usuario actual, `campaign_id`, `inspection_type` (`blades` o `tower`), `scheduled_date`, `notes`, `status = 'in_progress'` y `stage = 'planned'`; (3) muestra un toast "Campaña creada exitosamente"; (4) navega a la ficha del parque `/assets-wind/<windFarmId>` (o a `/inspections` si no hay parque). **No** se crea el estado `scheduled`, no se envían correos y no se redirige al Uploader ni a Ongoing. Si el INSERT de una inspección falla, esa turbina se omite en silencio y la campaña queda creada con menos inspecciones. Si falla la creación de la campaña o el servicio lanza un error, se muestra un toast de error.
---

### Req-18.6: Criterios de Aceptación Técnicos
**Criterios de aceptación técnicos:** (1) CREAR permanece deshabilitado si el nombre de campaña está vacío o no hay turbinas seleccionadas. (2) Las coordenadas del iframe Windy se actualizan al cambiar de parque (`useWindFarmCoordinates` por `windFarmId`). (3) Valores iniciales: Tipo = blades, Método = skyvisor, Fecha = hoy (ISO en UTC), Nombre de campaña = "<Mes en inglés> <Año>", todas las turbinas seleccionadas, parque = el de `?windFarm` o el primero de la lista (no hay toggle de notificaciones). (4) La tabla de subactivos se carga de forma asíncrona al cambiar de parque, con 7 filas esqueleto. (5) La ruta `/inspections/new` exige sesión iniciada (AuthGuard) y el ítem "New" aparece en el menú lateral; **no hay verificación de rol** (`inspector`, `supervisor`, `admin`) en la ruta ni en el formulario. (6) La campaña se guarda en la tabla `campaign` (singular) y cada inspección en la tabla `inspection` (singular) con `status = 'in_progress'` y `stage = 'planned'`.
---

### Req-18.7: Especificación Visual (UI)
**Especificación visual:** encabezado "Crear nueva inspección" / "Create new inspection" en `#111827`, negrita, con barra izquierda verde `#5A8F5A` de 4 px. Grilla de 3 columnas `1fr 1.4fr 1.6fr` con separación `--space-4`. Segmented controls con opción activa verde `#5A8F5A` + texto blanco y opción inactiva `--color-neutral-50`. DatePicker nativo con botón de calendario. Tabla de subactivos con separadores `#E5E7EB` y casillas verdes `#5A8F5A` (fila seleccionada con fondo `rgba(90,143,90,0.06)`). Iframe Windy con borde redondeado (`--radius-lg`), sin borde y alto mínimo 500 px. **No hay barra "Search all" en esta pantalla** (si existe, pertenece al `TopBar` global) y **no hay layout responsive específico**: la grilla es siempre de 3 columnas, sin cambios bajo 1280 px ni 768 px.
### Req-18.8: Notificaciones por correo al crear una campaña (pendiente de implementación)
- Si se mantiene la funcionalidad original, el formulario debe incluir un interruptor "Suscribirse a notificaciones por correo de nuevas inspecciones", activo por defecto, y la creación de la campaña debe invocar una función de envío de correo a inspectores y responsables del parque. Hoy no existe ni el interruptor ni el envío; si no se implementa, se mantiene eliminado Req-18.2.7.
### Req-18.9: Persistencia del método de inspección (pendiente)
- La selección `SKYVISOR` / `External` debe guardarse en la campaña o en la inspección (columna a definir, p. ej. `inspection_method`) para poder filtrarla en listados e informes; hoy se valida y se descarta.
### Req-18.10: Estado inicial de la inspección y errores parciales
- Las inspecciones creadas por este formulario se registran con `status = 'in_progress'` y `stage = 'planned'` y sin pala (`blade_id = null`; una sola inspección por turbina cubre las tres palas). La ficha del parque lista las campañas creadas.
- Si el alta de una inspección individual falla, el sistema debe informar al usuario (hoy la turbina se omite en silencio y solo se muestra el toast de éxito de la campaña).
### Req-18.11: Control de acceso por rol en Nueva inspección (pendiente)
- La ruta `/inspections/new` y el ítem de menú "New" deben restringirse a los roles `inspector`, `supervisor` y `admin` (Req-15.9 ya lo exige para el botón "Plan a New Inspection"); hoy cualquier usuario autenticado puede acceder.
### Req-18.12: Fecha y nombre de campaña por defecto según hora local e idioma (corrección)
- La fecha de inspección sugerida debe calcularse con la fecha local del navegador (no en UTC) y el nombre de campaña sugerido debe respetar el idioma activo (ej. "Diciembre 2026" en español).
---
## 19. Módulo de Reparaciones (Repair Workflow)
### Req-19.1: Campaña de reparación
- Una campaña de reparación es una fila de `campaign` con `type = 'repair'`, asociada a un parque y una turbina. Estados: `repair_open`, `repair_in_progress` y `repair_done`. Empieza en `repair_open` y avanza según el progreso que registra el equipo técnico.
- Se crea de dos formas: (a) automáticamente cuando se aprueba una cotización (ver Req-20.4), o (b) manualmente desde la ficha del parque con el botón "Nueva campaña de reparación".
- El nombre por defecto sigue el formato `CI<aleatorio> - <turbina> - <fecha>`.
- La ficha del parque (Req-15.6) separa las campañas por tipo con pestañas (inspecciones / reparaciones / limpieza / certificación de polipastos) y muestra un distintivo del tipo en cada fila.
- La tabla de reparaciones muestra la turbina (solo el nombre) y la columna "Cantidad de defectos". No incluye columna de reporte PDF ni columna de notas.
### Req-19.2: Flujo de reparación por defecto
- Ruta: `/repairs/:campaignId`. Accesible para todos los roles autenticados con acceso al parque.
- Los defectos se agrupan por pala (A/B/C), con grupos colapsables y colapsados por defecto. El título del grupo muestra "Pala Nº <número de serie>" cuando existe.
- Cada defecto se identifica con su código del paso ANALYZE (A1, A2, B1…) y con su `identifier` completo. Dentro de cada pala los defectos se ordenan por categoría (severidad descendente).
- Cada defecto sigue un ciclo de **21 etapas** definido en la tabla `repair_stage_catalog` (`sort_order` 1 a 21). Las etapas 4 a 13 pertenecen a dos grupos **opcionales** que el técnico activa desde la app móvil: "Laminación interior" y "Instalación de núcleo". Las demás son obligatorias.
- El nombre visible de cada etapa se lee en tiempo de ejecución desde `repair_stage.stage_label` (RPC `get_repair_photos_by_stage`), no del front. El catálogo del front (`src/constants/repair-stages.ts`) sirve solo como respaldo cuando el defecto aún no tiene datos de reparación.
- Para renombrar una etapa hay que actualizar `repair_stage` (filas existentes), `repair_stage_catalog` (repairs nuevos) y el catálogo del front.
- La web **no crea** fotos de reparación: las escribe la app móvil (`repair_photo`, con `defect_id`). La web lee, muestra el uploader real de cada foto (propietario del storage, con respaldo al técnico asignado) y escribe solo la selección para el informe.
### Req-19.3: Gestión de fotos
- Selección de fotos para el informe mediante estrella (selección optimista con indicador por foto).
- Las fotos seleccionadas se pueden reordenar arrastrando.
- Se pueden mover fotos entre etapas con drag & drop y subir fotos arrastrando archivos desde el disco local.
- Clic en una foto abre un visor ampliado (lightbox) con navegación anterior/siguiente.
- El rol `client` tiene acceso de solo lectura: puede generar y descargar el informe, pero no seleccionar ni reordenar fotos (la UI lo deshabilita y las políticas RLS lo bloquean).
- Se pueden eliminar defectos desde el workflow de reparación.
### Req-19.4: Informe PDF de reparación
- Portada con imagen `public/repairs.jpg`, título y subtítulo en el estilo del informe de inspección.
- Datos generales: país, cliente, fabricante, horas-hombre y técnicos, con formularios de edición. Se imprime nombre y apellido del usuario que genera el informe.
- Una página dedicada "Diseño de la pala" con el diagrama vectorial de definiciones (vista lateral) y la sección de categorización.
- Un bloque por etapa con encabezado bicolor, tabla de 4 columnas y foto grande, con todos los datos tomados de la base de datos.
- Las caras de la pala se indican con sus siglas entre paréntesis (SS/PS/LE/TE). Se muestran Z1/Z2 y la ubicación del daño en mm (`distance_from_root`); el largo es `(z1 + z2) / 2`.
- Incluye página de firma del gestor documental y página legal (ver Req-23.4).
- El pie de página "Generado por" muestra el parque.
- Una vez generado, el informe se puede volver a descargar sin regenerarlo (también el de inspección).
### Req-19.5: Importación de defectos desde Excel
- En `/inspections/upload` se puede importar una planilla de defectos para crear una campaña de reparación. La planilla incluye la columna `defect_identifier`.
- Hay comboboxes de parque y turbina, y una plantilla descargable.
- Cada importación queda en un historial persistente (`defect_import_records`) con el detalle por fila (resultado y errores).
---
## 20. Módulo de Cotizaciones y Órdenes de Trabajo (Quotes)
### Req-20.1: Navegación y vistas
- Rutas: `/quotes` (listado, con el mismo estilo de título que `/assets-wind`), `/quotes/new`, `/quotes/:id` y `/quotes/traceability`.
- El listado muestra un subtítulo distinto según el rol: equipo técnico o cliente.
### Req-20.2: Solicitud de cotización (cliente)
- El botón "Solicitar cotización" aparece en el paso 4 RESULTS solo para el perfil `client`.
- En `/quotes/new` los defectos disponibles se agrupan por pala (A/B/C) con el código del paso ANALYZE (A1/A2/B1), en grupos colapsables. Cada tarjeta muestra la categoría del defecto.
- Los defectos se pueden arrastrar (drag & drop) a la solicitud.
- Se excluyen los defectos que ya tienen una cotización vigente (estado `requested`, `quoted` o `approved`) o una reparación en curso. Una cotización `rejected` libera el defecto.
- Al crear la solicitud se guarda un `quote` en estado `requested` y un `quote_item` por defecto.
### Req-20.3: Respuesta del equipo técnico
- Por cada ítem se registra horas de trabajo, cantidad de técnicos, tarifa horaria y materiales (descripción, cantidad, costo unitario).
- Cálculos: mano de obra = horas × técnicos × tarifa; subtotal de materiales = suma de cantidad × costo unitario; total del ítem = mano de obra + materiales; total de la cotización = suma de ítems.
- Se elige la moneda (`currency`). Al enviar, la cotización pasa a `quoted` (botón "Enviar cotización") y se registran `quoted_by` y `quoted_at`.
### Req-20.4: Aprobación y órdenes de trabajo
- Al aprobar el cliente, la cotización pasa a `approved` y se crea una `work_order` por defecto (estado `open`) con el costo del ítem y la moneda.
- La aprobación crea automáticamente la campaña de reparación (`type = 'repair'`) del parque y la turbina (ver Req-19.1).
- Estados de cotización: `requested`, `quoted`, `approved`, `rejected`. Estados de orden de trabajo: `open`, `in_progress`, `done`, `cancelled`.
### Req-20.5: Trazabilidad
- `/quotes/traceability` muestra, por parque y turbina, el recorrido defecto → cotización → orden de trabajo → reparación, con importes formateados (es-CL), estado de cada orden y un gráfico de barras (Recharts).
---
## 21. Módulo de Limpieza de Turbina (Cleaning)
### Req-21.1: Campaña de limpieza
- `campaign.type = 'cleaning'`. Estados: `cleaning_open`, `cleaning_in_progress`, `cleaning_done`.
- Se crea desde la web (botón "Nueva campaña de limpieza", seleccionando la turbina). Ruta del flujo: `/cleaning/:campaignId`.
### Req-21.2: Estructura por zonas
- El flujo sigue el modelo de reparación, pero organizado por **zonas** (`src/constants/cleaning-zones.ts`) en lugar de etapas:
  - Palas: Pala A, Pala B, Pala C.
  - Nacelle: lado superior (techo), derecho, inferior, izquierdo y trasero.
  - Hub.
  - Torre.
- Las fotos viven solo en `cleaning_photo` (clave `campaign_id` + `zone_code`) y se leen con el RPC `get_cleaning_photos_by_zone`. La app móvil las escribe; la web nunca sube fotos de limpieza.
- La web escribe únicamente `cleaning_photo.metadata.selected_for_report`. El rol `client` es de solo lectura.
- Contrato completo con la app móvil: `docs/INSTRUCCIONES-APP-MOVIL-limpieza-turbina.md`.
### Req-21.3: Informe de limpieza
- Informe PDF propio con selección y reorden (drag & drop) de fotos, página de firma y página legal, igual que reparaciones.
---
## 22. Módulo de Certificación de Polipastos (Hoist Certification)
### Req-22.1: Campañas padre e hijas
- Una campaña de certificación agrupa muchas turbinas: una fila padre `type = 'hoist_certification_group'` (sin `turbine_id`) y una fila hija `type = 'hoist_certification'` por turbina, enlazada con `parent_campaign_id` (borrado en cascada).
- Estados: `hoist_open`, `hoist_in_progress`, `hoist_done`. El estado del padre se deduce de sus turbinas (todas terminadas → terminada; alguna iniciada → en curso).
- Rutas: `/hoist-certification/campaign/:groupId` (turbinas de la campaña) y `/hoist-certification/:campaignId` (certificación de una turbina). Se crea desde la pestaña "Certificación de polipastos" con "Nueva campaña de certificación".
### Req-22.2: Estructura y tipos de ítem
- Estructura fija (`src/constants/hoist-certification-steps.ts`): paso → subgrupo opcional → ítem tipado.
  1. Preparativos: viento inferior a 15 m/s, etiqueta del polipasto, certificado de peso patrón.
  2. Inspección visual y mecánica.
  3. Inspección crítica, con subgrupos: freno y embrague, cadena de carga, ojales de aluminio fundido.
  4. Verificación de torques.
  5. Prueba de carga (dinámica y estática).
  6. Certificación y cierre (pegatina verde o roja).
- Tipos de ítem: `photo` (solo fotos), `check` (cumple / no cumple, con fotos opcionales) y `measurement` (valor y fotos).
- Todos los ítems de inspección visual e inspección crítica son verificaciones (`check`). Las fotos y mediciones ya capturadas se conservan, pero un ítem de tipo verificación solo muestra el estado cumple / no cumple (no se mezcla con una medición "0 %" ni con "Sin dato").
- Los ítems `measurement` con `webEditable` permiten corregir el valor desde la web, en una caja de texto, antes de generar el informe.
- La web lee con el RPC `get_hoist_cert_items`; la app móvil escribe `hoist_cert_item` y `hoist_cert_photo`. Contrato: `docs/INSTRUCCIONES-APP-MOVIL-certificacion-polipastos.md`.
### Req-22.3: Datos de la revisión
- Cada certificación guarda `hoist_details` (etiqueta, fabricante, modelo, número de serie, año y condición). Fabricante, modelo, serie y año se rellenan por OCR de la foto de la etiqueta (ítem `prep_etiqueta_polipasto`) y se pueden corregir.
- La web guarda un comentario y una recomendación por certificación (`report_comment`, `report_recommendation`), que se imprimen en el informe de esa turbina.
### Req-22.4: Cierre y reapertura
- Una certificación terminada se puede reabrir (vuelve a "en curso"). Un chip de estado la identifica.
- Cada ítem de verificación admite edición manual cumple / no cumple desde la web.
### Req-22.5: Informes
- Informe individual por turbina, solo con datos completos.
  - Para el ítem de freno basta con una holgura medida.
  - El Anexo I oculta el ítem de freno si está vacío.
- Informe consolidado de la campaña en dos anexos:
  - **Anexo I**: polipastos certificados.
  - **Anexo II**: polipastos no certificados.
- Los cambios pedidos sobre un informe se aplican solo a la variante (Anexo I o Anexo II) de la que se habla.
- Incluyen firma del gestor documental y página legal (Req-23.4). Las fotos seleccionadas se pueden reordenar arrastrando.
---
## 23. Control de Acceso, Roles y Administración
### Req-23.1: Roles
- Roles soportados (`UserRole`): `inspector`, `supervisor`, `admin`, `client`, `technician`, `analyst_ss`, `analyst_sr`.
- Un usuario puede tener varios roles (tabla `user_roles`, con RLS). El mantenedor permite elegir uno o más; al menos uno es obligatorio y por defecto se propone `inspector`.
- `client` es de solo lectura sobre fotos de reparación, limpieza y certificación, y puede generar y descargar informes. Es el único rol que ve "Solicitar cotización".
### Req-23.2: Acceso por parque
- Todo usuario (administradores incluidos) ve únicamente los parques que tiene asignados en `wind_farm_user`. Sin asignación no puede listar el parque ni abrirlo por enlace directo.
- Las políticas SELECT de `wind_farm`, `turbine`, `blade`, `inspection`, `evidence`, `defect` y `defect_image` validan la asignación con la función `user_can_access_farm()` (SECURITY DEFINER, `search_path` vacío). Las políticas de escritura siguen basadas en el rol.
- Un usuario local necesita fila en `wind_farm_user` para ver parques, aunque sea admin.
### Req-23.3: Mantenedor de usuarios (`/admin/users`, solo `admin`)
- Campos: nombre, apellido, RUT, correo, roles y parques asignados.
- El RUT es obligatorio, único (tolerando nulos), con guion automático y validación en vivo.
- La contraseña debe cumplir una política de fuerza media.
- Borrar un usuario con historial está permitido: las claves foráneas hacia `profiles` pasan a `ON DELETE SET NULL`. El sistema muestra un mensaje claro cuando el borrado no es posible.
- Los informes PDF muestran nombre y apellido del usuario que los genera.
### Req-23.4: Mantenedor de activos (`/admin/assets`, solo `admin`)
- CRUD de parques, turbinas y palas. Los parques se agrupan por país. En el menú la entrada se llama "Parques".
- Botón de borrado de parque con confirmación. El RPC `delete_wind_farm_cascade(p_wind_farm_id, p_dry_run)` (solo `admin`) elimina el parque y todo lo que depende de él en una sola transacción. Con `p_dry_run = true` devuelve el conteo por tabla sin cambiar nada, para mostrarlo antes de confirmar.
- Cada parque tiene un **gestor documental** (`wind_farm.manager_name`, `manager_role`). Los nombres seleccionables están en `src/constants/document-managers.ts`. Su firma se imprime en una página de firma, seguida de una página legal, en los informes de reparación, limpieza y certificación de polipastos.
---
## 24. Cargas de Datos (Uploads)
### Req-24.1: Vista de cargas
- Ruta `/inspections/upload`. Un registro por cada sincronización de fotos de campaña; el estado de sincronización se deriva de `campaign.status` (`awaiting_photos` = en curso; otro estado = cargado).
- Tiene pestañas para cargas de fotos, importación de defectos (Req-19.5) y carga masiva de turbinas y palas.
### Req-24.2: Carga masiva de turbinas y palas
- Se importa desde una planilla con plantilla descargable. Las palas se crean con un trigger al crear la turbina.
---
## 25. Cambios al Informe PDF de Inspección y a la Anotación
### Req-25.1: Informe PDF de inspección
- Portada con la imagen `portada.jpeg` sobre fondo verde y un haz de escaneo verde desde el ojo del logo hacia el buje de la turbina.
- Índice con números de página, datos de la turbina, nombre del usuario, mapa del terreno con ícono de turbina y enlace a Google Maps, y anotaciones dibujadas sobre las imágenes de defectos.
- La rotación aplicada a una foto en el paso ANNOTATE se propaga al paso ANALYZE y al PDF.
- El PDF usa la severidad del defecto como categoría.
### Req-25.2: Anotación (paso 2)
- Herramienta lápiz: polígono cerrado por clics con vértices arrastrables. La tecla Escape cancela el dibujo en curso.
- Botón de rotar la foto 90°.
- Los tipos de anotación se leen desde la base de datos (`useAnnotationTypes`).
- La distancia a la raíz (`root_distance`) se calcula automáticamente con `blade_root_distance` y el desplazamiento Y.
- La primera anotación y el primer informe de una inspección hacen avanzar su etapa automáticamente.
### Req-25.3: Paso 3 y numeración
- El paso ANALYZE permite eliminar una anotación junto con su defecto.
- Editar un defecto desde RESULTS navega a ANALYZE con el defecto preseleccionado.
- La numeración del defecto dentro de la campaña (`defect_number`) se guarda en la base de datos (migración con relleno y RPC de recálculo) para que cualquier aplicación la lea. `defect_identifier` es el identificador completo usado en reparaciones.
### Req-25.4: Internacionalización
- La interfaz está traducida al español e inglés con terminología del sector eólico (`useLanguage`).

---
## 26. Discrepancias y Deuda Técnica Conocidas (informativo)
Hallazgos de la revisión completa del 2026-12-02. No son requisitos nuevos: son diferencias entre lo que dicen las secciones anteriores y lo que hace el sistema hoy.
### Seguridad
- `SharedResults.tsx` inicia sesión con una credencial fija de administrador para cualquier visitante del enlace público (`/shared/:windFarmId/:turbineId`). Debe reemplazarse por una función servidor o una política de lectura limitada al token.
- La interfaz oculta acciones de escritura al rol `supervisor` (`WindFarmDetail`, `DetailsBlock`, `DocumentDropbox`), mientras que las políticas RLS de `campaign` y `asset_document` las permiten a `supervisor` y `admin`. La lógica del cliente y la de la base de datos no coinciden.
### Funciones incompletas
- Req-15.14: el estado Analyze es rojo solo en `CampaignAccordion`; `SubassetDetail` y `EditCampaignModal` lo siguen mostrando en amarillo.
- El botón "PDF report" de `SubassetDetail` no tiene acción (`onClick`).
- `useCampaignResults` fija `resolved: false`, por lo que el contador de defectos resueltos de la campaña siempre es 0.
- Req-15.6: la duplicación de campañas no está implementada.
- Req-1.3: no se muestra mensaje explicativo al expirar la sesión.
- Req-18.8 y Req-18.9 (correo al crear campaña y persistencia del método) son pendientes de implementación.
- Req-17.10 y Req-17.11: las notas de pala y de subasset, el interruptor Resolved y varios datos del paso INSPECT no se persisten.
### Código sin uso
- `mapSupabaseError`, `useGlobalSearch`, `useBladeHistory`, `EvidenceGallery`, `DefectPanel`, `useReportGeneration`, `useTheme`, `sonner` y `LoginV2` no tienen consumidores. La búsqueda global del TopBar no ejecuta ninguna acción.
- Las Edge Functions `generate-report`, `generate-consolidated-report` y `ocr-coating-method` no se invocan desde la interfaz.
### Infraestructura
- El CHECK de `inspection.stage` en las migraciones (`to_plan`, `uploaded`, `annotated`, `analyzed`, `finalized`) no coincide con los valores que usa el código (`planned`, `inspect`, `annotate`, `analyze`, `report`).
- `ci.yml` no ejecuta `vite build`. `e2e.yml` y `smoke.yml` dependen de `deployment_status`, que no se dispara con los despliegues manuales de Vercel.
- Los buckets `inspection-photos` y `asset-documents` y varias tablas del equipo móvil (reparación, cotización, limpieza, certificación) no están en las migraciones de este repositorio.
