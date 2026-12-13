# Auditoría: Ubicaciones, Oficinas y Depósitos

Fecha: 2026-12-13. Alcance: `Edificio`, `Ubicacion`, `Oficina`, `Deposito` y su uso desde `Bien`, `StockInsumo`, `Asignacion` y las bitácoras.

---

## 1. Qué es cada cosa (diseño original)

| Entidad | Rol | Pregunta que responde |
| --- | --- | --- |
| `Edificio` | Inmueble de una `Empresa`. | ¿En qué sede? |
| `Ubicacion` | **Lugar físico concreto** dentro del edificio. Es la **única** referencia de lugar que usan `Bien.ubicacionId`, `StockInsumo`, `RemitoDetalle`, `MovimientoBien`, `RemitoInsumoDetalle` y `MovimientoInsumo`. | ¿Dónde está físicamente? |
| `Oficina` | **Especialización** de una `Ubicacion` tipo `OFICINA`: le agrega datos organizacionales (`direccionId`, interno, responsables, asignaciones). | ¿De qué área es ese lugar y quién responde? |
| `Deposito` | **Especialización** de una `Ubicacion` tipo `DEPOSITO`: le agrega `codigo` y `descripcion`. | ¿Qué depósito es? |

El `tipo` de `Ubicacion` **no es una categoría** reutilizable: indica *qué especialización puede colgar de ese lugar*. El tipo `EDIFICIO` no tiene tabla especializada (sirve para espacios comunes: hall, pasillo, playón).

Patrón aplicado: herencia tabla-por-subtipo (*class table inheritance*). La `Ubicacion` es el "padre" y `Oficina`/`Deposito` los "hijos", con relación **1:1**. Esto se garantizaba en MySQL con:

- `UNIQUE(ubicacion_id)` en `oficinas` y `depositos` → una ubicación tiene como máximo una oficina o un depósito.
- FK compuesta `(ubicacion_id, edificio_id, tipo_ubicacion) → ubicaciones(id, edificio_id, tipo)` + `CHECK tipo_ubicacion = 'OFICINA'|'DEPOSITO'` → la especialización coincide en tipo y edificio.
- `init-models.js`: `Ubicacion.hasOne(Oficina)` / `Ubicacion.hasOne(Deposito)`.

```mermaid
flowchart LR
    E["Edificio"] --> U1["Ubicacion #10 (OFICINA) 'Of. 204 - Compras'"]
    E --> U2["Ubicacion #11 (DEPOSITO) 'Depósito PB'"]
    E --> U3["Ubicacion #12 (EDIFICIO) 'Hall'"]
    U1 --- O["Oficina 'Compras' (1:1)"]
    U2 --- D["Deposito 'DEP-01' (1:1)"]
    B["Bien"] -->|ubicacionId = 10| U1
```

Con este diseño, `bien → ubicacion → oficina` responde **exactamente** dónde está el bien.

---

## 2. Qué pasa hoy (implementación real)

### 2.1 Se rompió el 1:1

- Commit `237a1de` agregó la migración `20261203000002-remover-unicidad-oficina-deposito.js`, que **eliminó `UNIQUE(ubicacion_id)`** en `oficinas` y `depositos`.
- Motivo: el seeder `20261203000001-ministerio-transporte-organizacion.js` crea **una** ubicación `OFICINA` ("OFICINAS ADMINISTRATIVAS") por edificio y cuelga **las 102 oficinas** de la ubicación del primer edificio.
- Los datos cargados a mano siguieron el mismo criterio: dos ubicaciones por edificio (una `OFICINA`, una `DEPOSITO`) y cientos de oficinas sobre ellas.

Resultado: en la base la relación es **1:N**, pero el código sigue modelando **1:1**.

```mermaid
flowchart LR
    E["Edificio Sede Central"] --> U1["Ubicacion #1 (OFICINA) 'OFICINAS ADMINISTRATIVAS'"]
    E --> U2["Ubicacion #2 (DEPOSITO)"]
    U1 --- O1["Oficina A"]
    U1 --- O2["Oficina B"]
    U1 --- O3["... Oficina N"]
    B1["Bien X"] -->|ubicacionId = 1| U1
    B2["Bien Y"] -->|ubicacionId = 1| U1
```

### 2.2 Consecuencias concretas

| # | Problema | Dónde | Impacto |
| --- | --- | --- | --- |
| 1 | **No se puede saber en qué oficina está un bien** a partir de su ubicación: todos los bienes de todas las oficinas apuntan a la misma `Ubicacion`. | `Bien.ubicacionId` | Es exactamente lo que estás viendo. "Dónde" solo responde "Oficinas administrativas de la Sede X". |
| 2 | `AsignacionService.create` toma `oficina.ubicacionId` como destino. Asignar a la Oficina A o a la Oficina B deja **la misma** ubicación. | `asignacion.service.js` (L226-L278) | `MovimientoBien` / `RemitoDetalle` registran "de ubicación 1 a ubicación 1": la traza física no dice nada. |
| 3 | Un `TRASLADO` entre dos oficinas de la misma ubicación es imposible de registrar: el `CHECK` de `remito_detalles` exige `ubicacion_anterior_id <> ubicacion_nueva_id`. | migración `20261128000001` | El traslado físico real queda sin documentar. |
| 4 | `Ubicacion.hasOne(Oficina)` devuelve **una oficina arbitraria**. | `init-models.js` L302-L342 | `include: "oficina"` desde una ubicación o desde un bien da datos engañosos. |
| 5 | `Deposito.tieneBienes()` y `DepositoDAO.contarDependencias()` cuentan por `ubicacionId`. | `deposito.model.js`, `deposito.dao.js` | Si dos depósitos comparten ubicación, ambos reportan los mismos bienes/stock y ninguno se puede eliminar. |
| 6 | `StockInsumo` es único por `(insumo, ubicacion)`. | `uq_stocks_insumos_insumo_ubicacion` | Con depósitos compartiendo ubicación, el stock no se puede separar por depósito. |

### 2.3 Cómo se responde hoy "dónde está un bien"

Hoy, de forma indirecta, el dato más preciso sale de la **asignación vigente**, no de la ubicación:

1. `Asignacion` vigente con `oficinaId` → esa oficina.
2. `Asignacion` vigente con `empleadoId` → `AdscripcionEmpleado` vigente → `oficinaId`.
3. `Asignacion` con `direccionId` o bien `DISPONIBLE` → solo se sabe la `Ubicacion` (zona del edificio).

Esto mezcla dos conceptos distintos: **responsabilidad** (quién responde: `Asignacion`) y **localización** (dónde está: `Ubicacion`). Un bien asignado a un empleado puede estar físicamente en otra oficina, y un bien disponible en depósito no tiene asignación.

---

## 3. Recomendación: volver al 1:1 sin refactor de modelos

La estructura de modelos **es correcta**; lo que se desvió es la carga de datos (y la migración que la habilitó). Restaurar el 1:1 no toca `Bien`, `StockInsumo`, remitos, movimientos ni la API pública.

### 3.1 Regla operativa

> **Cada `Oficina` y cada `Deposito` tiene su propia `Ubicacion`.** La ubicación se crea junto con la oficina/depósito, en la misma transacción.

### 3.2 Cambios aplicados (acotados)

| Paso | Cambio | Archivos |
| --- | --- | --- |
| 1 | Alta acoplada: `OficinaService.create` / `DepositoService.create` crean la `Ubicacion` (mismo `edificioId`, `tipo` correspondiente, `nombre`, `piso`) cuando no se envía `ubicacionId`, dentro de `executeWithTraceability`. | `oficina.service.js`, `deposito.service.js`, helper compartido |
| 2 | Migración de datos: por cada oficina/depósito que comparta ubicación, crear una `Ubicacion` propia y reapuntarla. | nueva migración |
| 3 | Reubicar bienes solo si una asignación activa inequívoca identifica una oficina directamente, o si el empleado tiene exactamente una adscripción activa ligada a oficina. Las ubicaciones ambiguas/no mapeadas quedan intactas. No se crean `MovimientoBien`. | migración forward |
| Stock | Mantener `StockInsumo` en su ubicación legacy. Cuando varios depósitos comparten una ubicación, el saldo agregado no permite repartir cantidades por depósito; queda pendiente de conciliación manual. No se crean movimientos físicos. | migración forward |
| 4 | Restaurar `UNIQUE(ubicacion_id)` en `oficinas` y `depositos` (es el `down` de `20261203000002`). | nueva migración |
| 5 | Corregir el seeder para crear una ubicación por oficina. | `20261203000001-ministerio-transporte-organizacion.js` |

Las ubicaciones compartidas originales se conservan para no alterar referencias históricas. Las nuevas altas no deben reutilizarlas. La migración no las desactiva automáticamente porque puede quedar allí inventario que no se pudo atribuir.

La migración `20261213000001` corrige bienes solo cuando estaban en una ubicación compartida y una única asignación vigente los vincula a una oficina activa, directamente o mediante una única adscripción vigente del empleado. Bienes eliminados, asignaciones ambiguas y ubicaciones fuera de ese caso no se modifican. El `down` elimina los índices únicos, pero conserva la división de ubicaciones y la corrección de bienes: los valores previos no pueden reconstruirse sin una copia de datos.

### 3.3 Consulta resultante para "dónde está un bien"

```js
const bien = await models.Bien.findByPk(id, {
  include: [{
    association: "ubicacion",
    include: ["edificio", "oficina", "deposito"],
  }],
});
// bien.ubicacion.oficina ?? bien.ubicacion.deposito ?? bien.ubicacion (tipo EDIFICIO)
```

Con el 1:1 restaurado, `AsignacionService` pasa a resolver ubicaciones precisas **sin cambios de código**, porque ya usa `oficina.ubicacionId`.

---

## 4. Alternativa: aceptar el 1:N (ubicación = zona)

Si se decide que `Ubicacion` es una "zona" del edificio y no un lugar puntual:

- Cambiar `hasOne` → `hasMany` en `init-models.js` (alias `oficinas`, `depositos`) y revisar los `include` que usan `oficina`/`deposito` desde `Ubicacion`.
- Reescribir `Deposito.tieneBienes()` y `DepositoDAO.contarDependencias()`.
- Asumir que **el sistema no puede saber dónde está un bien disponible ni separar stock por depósito**, y que los traslados entre oficinas de la misma zona no son registrables.

| | 1:1 (recomendado) | 1:N (zona) |
| --- | --- | --- |
| Esfuerzo | Medio: migración de datos + alta acoplada | Bajo: cambiar asociaciones y 2 métodos |
| Precisión de "dónde está" | Exacta | Solo zona; depende de la asignación |
| Stock por depósito | Sí | No |
| Traslado entre oficinas | Registrable | Bloqueado por `CHECK` |
| Coherencia con el diseño y la documentación | Total | Hay que redefinir el dominio |

---

## 5. Hallazgos menores

- `Oficina.piso` duplica `Ubicacion.piso`. Con 1:1 conviene tomar el de `Ubicacion` como fuente única.
- `Oficina.edificioId` / `Deposito.edificioId` son redundantes con `ubicacion.edificioId`, pero son **intencionales**: participan en la FK compuesta que impide mezclar edificios.
- El hook `beforeSave` de `Oficina`/`Deposito` valida tipo y edificio, pero no impide compartir ubicación. Al restaurar el `UNIQUE`, la base lo garantiza.
