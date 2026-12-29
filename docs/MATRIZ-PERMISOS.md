# Matriz de permisos propuesta (P1) — BORRADOR para aprobar

Objetivo: reemplazar las policies de escritura con condición `true` (cualquier usuario autenticado) por reglas por rol. Principio: deny by default y mínimo privilegio (OWASP A01). Este documento NO cambia nada; es la propuesta que se aprueba o corrige antes de escribir la migración.

## Evidencia usada
- Roles en uso (`user_roles`): admin (5 usuarios), technician (16), inspector (1), supervisor (1), analyst_sr (1). El front además define `analyst_ss` y `client` (sin usuarios hoy). 17 perfiles, todos con rol.
- La app móvil (`wind_farm_drone`) escribe: campaign (POST/PATCH), cleaning_photo (POST/DELETE), defect (PATCH), hoist_cert_item (POST), hoist_cert_photo (POST/DELETE), inspection (POST/PATCH), inspection_photo (POST), repair (POST/PATCH), repair_photo (POST/DELETE), repair_stage (POST/PATCH), work_order (PATCH), RPC `set_field_campaign_status`. NUNCA borra defectos, reportes, cotizaciones, reparaciones ni etapas.
- Policies ya restringidas por rol (no tocar): wind_farm, turbine, user_roles, wind_farm_user (admin/supervisor), y los "techs manage ..." en repair, repair_photo, repair_stage, cleaning_photo, hoist_cert_item, hoist_cert_photo (technician, inspector, admin, supervisor...).
- En un `FOR ALL` la condición `USING (true)` rige SELECT, DELETE y el acceso a la fila en UPDATE; `WITH CHECK` rige INSERT/UPDATE. Por eso `campaign` y `asset_document` ya limitan INSERT/UPDATE a supervisor/admin, pero su DELETE está abierto.
- Contradicción a resolver: la policy dice "Supervisors and admins can manage asset documents", pero el front (`DocumentDropbox`) impide subir y borrar al supervisor (`role !== 'supervisor'`).

## Grupos de roles
| Grupo | Roles | Uso |
|---|---|---|
| LEAD | admin, supervisor | Gestión |
| ANALYSIS | admin, supervisor, inspector, analyst_sr, analyst_ss | Anotar, defectos, informes |
| FIELD | admin, supervisor, inspector, technician | Terreno y app móvil |
| STAFF | todos los internos (admin, supervisor, inspector, technician, analyst_sr, analyst_ss) | Cualquier empleado; excluye `client` y usuarios sin rol |
| ADMIN | admin | Acciones destructivas |

## Matriz: hoy → propuesto
`true` = cualquier autenticado hoy. Solo se listan las acciones que cambian.

| Tabla | Acción | Hoy | Propuesto |
|---|---|---|---|
| annotation | INSERT / UPDATE / DELETE | true | ANALYSIS |
| annotation_comment | INSERT | true | STAFF |
| annotation_comment | DELETE | true | ANALYSIS |
| asset_document | DELETE | true (ALL) | LEAD (ver pregunta 2) |
| campaign | DELETE | true (ALL) | LEAD |
| campaign | INSERT | true | FIELD (la app móvil crea campañas) |
| defect | INSERT | true | ANALYSIS |
| defect | UPDATE (2 policies) | true | STAFF (la app móvil hace PATCH) |
| defect | DELETE | true | ANALYSIS |
| defect_comment | DELETE | true | ANALYSIS |
| defect_import, defect_import_row | INSERT | true | ANALYSIS |
| inspection | UPDATE (etapa y vertical_blade) | true | STAFF |
| inspection_photo | INSERT | true | FIELD |
| inspection_photo | UPDATE | true (ALL) | FIELD |
| inspection_photo | DELETE | true (ALL) | LEAD |
| quote | INSERT | true | STAFF + client (el cliente solicita) |
| quote | UPDATE | true | LEAD + client (el cliente responde) |
| quote | DELETE | true | ADMIN |
| quote_item | INSERT / UPDATE | true | LEAD |
| quote_item | DELETE | true | ADMIN |
| work_order | INSERT | true | LEAD |
| work_order | UPDATE | true | FIELD (la app móvil hace PATCH) |
| work_order | DELETE | true | ADMIN |
| repair | DELETE | true | LEAD |
| repair_stage | DELETE | true | LEAD |
| repair_photo | DELETE | true | FIELD (la app móvil borra fotos) |
| cleaning_photo | DELETE | true (ya aplicada solo a authenticated) | FIELD |
| hoist_cert_photo | DELETE | true (ya aplicada solo a authenticated) | FIELD |
| report | UPDATE | true | LEAD |
| report | DELETE (2 policies) | true | LEAD |

Resultado esperado: un usuario autenticado sin rol interno, o con rol `client`, deja de poder escribir en las tablas operativas. Un técnico deja de poder borrar defectos, reportes, cotizaciones, campañas y reparaciones. No cambia ninguna lectura.

## Decisiones abiertas (necesito tu respuesta)
1. ¿`analyst_sr` y `analyst_ss` pueden borrar defectos y anotaciones, o solo admin/supervisor/inspector?
2. `asset_document`: ¿el supervisor debe poder subir y borrar documentos (como dice la policy) o no (como dice el front)? La matriz asume que sí; hay que alinear el front o la policy.
3. ¿El rol `client` existe de verdad? Si no hay clientes, `quote` queda en LEAD/ADMIN sin excepciones.
4. ¿Un inspector puede borrar fotos de inspección (`inspection_photo`) o solo LEAD? La matriz asume solo LEAD.
5. ¿Borrar comentarios (`defect_comment`, `annotation_comment`) debe limitarse al autor además del rol?

## Cómo se implementaría (tras aprobar)
1. `node scripts/rls-snapshot.mjs /tmp/before.json` (lecturas por rol; hoy igual a `docs/rls-baseline.json`).
2. Una migración idempotente por grupo de tablas: borrar la policy abierta y crear la nueva con `(select user_has_any_role(ARRAY[...]))`. Las policies redundantes que sobran se eliminan; esto además resuelve la mayoría de las 50 advertencias de "múltiples policies permisivas".
3. Probar la migración dentro de `BEGIN ... ROLLBACK` en producción, simulando un usuario por rol (`set_config('request.jwt.claims', ...)` + `set local role authenticated`) y comprobando que cada celda de la matriz da permitido/denegado. Falta crear el script `scripts/rls-write-check.mjs` que automatice esta prueba (INSERT/UPDATE/DELETE con rollback por rol y tabla).
4. Aplicar, registrar con `supabase migration repair`, comparar el snapshot y ejecutar los advisors.
5. Probar a mano los flujos que usa la app móvil con un usuario `technician` (subir fotos, mover etapas, borrar foto) antes de dar por cerrado.
6. Riesgo principal: la app móvil. Si usa un flujo no listado arriba, una restricción podría romperlo. Por eso FIELD y STAFF incluyen a technician donde la app móvil escribe.
