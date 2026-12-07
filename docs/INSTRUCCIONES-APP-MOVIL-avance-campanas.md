# Lógica del dashboard "Avance de campañas" — para el app móvil

Instrucciones para el equipo del **app móvil** para mostrar en la aplicación el mismo avance que muestra la web en **Resumen → Avance de campañas** (`/progress`).

La web **solo lee** datos que el app ya escribe. No hay tablas, columnas ni RPC nuevas: todo se calcula en el cliente con lecturas a `rest/v1/...` (las mismas tablas que el app ya usa). Si el app aplica estas mismas reglas, los números del app y de la web coinciden.

Implementación de referencia en la web: `src/services/campaignProgress.service.ts` (datos y fórmulas) y `src/pages/CampaignProgress.tsx` (pantalla).

---

## 1. Qué muestra

Por **parque** (`wind_farm`) y por **tipo de campaña** (Reparaciones, Limpieza, Certificación de polipastos), solo los tipos que el parque tenga:

| Bloque | Contenido |
|---|---|
| Indicadores | Campañas · Unidades completadas / total · Avance actual % · Variación últimos 7 días (pp) · Ítems hechos hoy |
| Gráfico 1 | **Avance acumulado por día** (%): una línea por campaña + línea "Total" si hay más de una |
| Gráfico 2 | **Trabajo realizado por día**: barras apiladas por campaña con la cantidad de ítems hechos cada día |
| Tabla | Una fila por campaña (unidades completadas, % avance, variación 7 días, última actividad); se despliega para ver cada unidad (turbina o reparación) |

Periodo: desde el inicio · últimos 30 días · últimos 7 días. Los datos se recargan cada 5 minutos.

---

## 2. Conceptos

- **Unidad**: lo que se completa. Limpieza y polipastos = **una turbina**. Reparaciones = **una reparación** (un `work_order`, es decir, un defecto/pala).
- **Ítem**: la pieza mínima de avance de una unidad (una zona, un ítem del checklist, una etapa).
- **Fecha del ítem** (`doneAt`): cuándo quedó hecho. Es la **primera** foto del ítem (`captured_at`, si es null `created_at`) o, para ítems sin foto, el `created_at` de la fila.
- **Día**: fecha **local** del dispositivo (YYYY-MM-DD) de `doneAt`.

---

## 3. Reglas por tipo

### 3.1 Limpieza (`campaign.type = 'cleaning'`)

- Cada campaña de limpieza es **una turbina** (`campaign.turbine_id`). En el dashboard se **agrupan por `campaign.name`** dentro del parque (ej. "Limpieza Octubre 2026" con 7 turbinas = 1 campaña de 7 unidades).
- **Ítems = 10 zonas hoja**, siempre las mismas:
  `palas_a, palas_b, palas_c, nacelle_superior, nacelle_derecho, nacelle_inferior, nacelle_izquierdo, nacelle_trasero, hub, torre`
- Una zona está **hecha** cuando tiene ≥ 1 foto en `cleaning_photo` (por `campaign_id` + `zone_code`).
- `doneAt` = la foto más antigua de esa zona.
- Turbina **completada** = las 10 zonas hechas.

Lecturas:
```
GET rest/v1/campaign?select=id,name,created_at,turbine:turbine_id(name)&wind_farm_id=eq.{wf}&type=eq.cleaning
GET rest/v1/cleaning_photo?select=campaign_id,zone_code,captured_at,created_at&campaign_id=in.(...)
```

### 3.2 Certificación de polipastos (`campaign.type = 'hoist_certification_group'`)

- La campaña es la **campaña padre** (`hoist_certification_group`). Sus **unidades** son las campañas hijas (`type = 'hoist_certification'`, `parent_campaign_id = padre.id`), una por turbina.
- **Ítems = 25** (los ítems del catálogo, con estas reglas):
  - `photo` → hecho si tiene ≥ 1 foto en `hoist_cert_photo` (`campaign_id` + `item_code`). `doneAt` = foto más antigua.
  - `check` → hecho si `hoist_cert_item.passed` no es null (cumple **o** no cumple). `doneAt` = `hoist_cert_item.created_at`.
  - `measurement` → hecho si `hoist_cert_item.measurement_value` no es null ni vacío. `doneAt` = `created_at`.
  - **Freno**: `freno_holgura_020_050` y `freno_holgura_050_100` son alternativos → cuentan como **1 solo ítem**, hecho si cualquiera de los dos tiene valor (`doneAt` = el más antiguo).
- Turbina **completada** = sus 25 ítems hechos (misma regla que habilita "Generar informe" en la web).

Códigos de ítem (26 en el catálogo; el par de freno cuenta como 1 → 25):

| Tipo | Códigos |
|---|---|
| photo | `prep_viento`, `prep_etiqueta_polipasto`, `cierre_pegatina` |
| check | `visual_caja_cadena`, `visual_gancho`, `visual_goma_plastico`, `visual_cable_control`, `visual_sin_ruido`, `visual_lubricacion_cadena`, `visual_nivel_aceite`, `visual_switch_limite`, `cadena_sin_desgaste`, `cadena_espesor`, `cadena_alargamiento`, `cadena_rueda_guia`, `ojales_tintas_penetrantes`, `ojales_arandela_seguro`, `ojales_distancia`, `torque_caja_cadena`, `torque_viga_transversal`, `carga_dinamica`, `carga_estatica` |
| measurement | `freno_holgura_020_050` / `freno_holgura_050_100` (cuentan como 1), `embrague_pruebas_iniciales`, `embrague_pruebas_finales` |

> `prep_certificado_peso` (Certificado de peso patrón) **ya no existe**: no cuenta aunque haya fotos antiguas.

Lecturas:
```
GET rest/v1/campaign?select=id,name,created_at&wind_farm_id=eq.{wf}&type=eq.hoist_certification_group
GET rest/v1/campaign?select=id,parent_campaign_id,type,turbine:turbine_id(name)&parent_campaign_id=in.(...)
GET rest/v1/hoist_cert_item?select=campaign_id,item_code,passed,measurement_value,created_at&campaign_id=in.(...)
GET rest/v1/hoist_cert_photo?select=campaign_id,item_code,captured_at,created_at&campaign_id=in.(...)
```

### 3.3 Reparaciones (`campaign.type = 'repair'`)

- Campaña → `campaign.quote_id` → `work_order` (por `quote_id`) → `repair` (por `work_order_id`) → `repair_stage` (por `repair_id`) → `repair_photo` (por `repair_stage_id`).
- **Unidad = un `work_order`** (etiqueta: nombre de la turbina + `blade_side`). Si aún no tiene `repair`, cuenta con 0 de 11 etapas.
- **Ítems = las etapas visibles** de esa reparación: etapas con `optional = false`, más las opcionales con `enabled = true` (grupos desbloqueados por el técnico). Las opcionales bloqueadas **no cuentan**.
- Una etapa está **hecha** cuando tiene ≥ 1 foto en `repair_photo`. `doneAt` = la foto más antigua.
- Si `repair.status = 'completed'`: la reparación vale **100%**; las etapas sin foto se cuentan hechas en `repair.completed_at`.
- Reparación **completada** = `status = 'completed'` o todas sus etapas visibles hechas.
- No se usa `repair.progress_percent` ni `repair_stage.status` / `completed_at` (hoy no reflejan el avance de forma consistente).

Lecturas:
```
GET rest/v1/campaign?select=id,name,created_at,quote_id&wind_farm_id=eq.{wf}&type=eq.repair
GET rest/v1/work_order?select=id,quote_id,blade_side,turbine:turbine_id(name)&quote_id=in.(...)
GET rest/v1/repair?select=id,work_order_id,status,completed_at&work_order_id=in.(...)
GET rest/v1/repair_stage?select=id,repair_id,optional,enabled&repair_id=in.(...)
GET rest/v1/repair_photo?select=repair_stage_id,captured_at,created_at&repair_stage_id=in.(...)
```

> PostgREST devuelve máximo 1000 filas por request: paginar con `Range` / `offset` y partir los `in.(...)` en bloques de ~50 ids.

---

## 4. Fórmulas

Para una unidad `u` con `total` ítems y su lista `doneAt`:

```
hechos(u, día)  = cantidad de doneAt con fecha local <= día
avance(u, día)  = min(1, hechos(u, día) / u.total)
```

Para una campaña (o un tipo completo = todas sus unidades):

```
avance(campaña, día) = promedio de avance(u, día) de sus unidades × 100   (1 decimal)
itemsDelDía(día)     = cantidad de doneAt cuya fecha local == día
completadas(día)     = unidades completadas cuyo último doneAt <= día
variación7d          = avance(hoy) − avance(hoy − 7 días)            (en puntos porcentuales)
últimaActividad      = doneAt más reciente
```

- **Avance actual** = `avance(hoy)`.
- **Eje X** de los gráficos: cada día desde la fecha más antigua entre `campaign.created_at` y los `doneAt`, hasta hoy (o los últimos 30 / 7 días).
- El promedio es **por unidad** (cada turbina/reparación pesa lo mismo), no por ítem.

Pseudocódigo (Kotlin):

```kotlin
data class Unit(val label: String, val total: Int, val doneAt: List<Instant>, val completed: Boolean)

fun localDay(t: Instant): LocalDate = t.atZone(ZoneId.systemDefault()).toLocalDate()

fun progressAt(units: List<Unit>, day: LocalDate): Double {
    if (units.isEmpty()) return 0.0
    val sum = units.filter { it.total > 0 }.sumOf { u ->
        minOf(1.0, u.doneAt.count { localDay(it) <= day }.toDouble() / u.total)
    }
    return Math.round(sum / units.size * 1000) / 10.0
}

fun itemsOn(units: List<Unit>, day: LocalDate) =
    units.sumOf { u -> u.doneAt.count { localDay(it) == day } }
```

---

## 5. Ejemplo de verificación

Fila de Mogote, limpieza "Limpieza Octubre 2026": 7 turbinas × 10 zonas = 70 zonas; 7 zonas con foto → avance = 7 / 70 = **10%** (mismo valor que la web).

---

## 6. Limitaciones conocidas

- En polipastos, la fecha de un `check` o `measurement` es el `created_at` de la fila (primer envío desde el app). Si después se corrige el valor, el día no cambia.
- En reparaciones, el avance depende de que el técnico tome al menos una foto por etapa; una etapa trabajada sin foto no suma.
- Limpieza no tiene alcance por zonas: toda campaña cuenta las 10 zonas.
