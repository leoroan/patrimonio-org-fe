Aquí tienes el **camino feliz** resumido, separado por tipo de activo.

---

### 1. Entrega de un Bien Patrimonial (ej. notebook, impresora)

| Paso           | Modelo                     | Qué se hace                                                                                                          |
| -------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1              | `Bien`                     | Verificar que exista y esté `DISPONIBLE` (`puedeSerAsignado()`).                                                     |
| 2              | `Asignacion`               | Crear asignación vigente (`fechaHasta: null`) hacia **exactamente un** destinatario (Empleado, Oficina o Dirección). |
| 3              | `Bien`                     | Actualizar `estado = ASIGNADO` y, si el destinatario es una Oficina con ubicación, actualizar `ubicacionId`.         |
| 4              | `MovimientoBien`           | Registrar movimiento tipo `ASIGNACION` con ubicación anterior y nueva reales.                                        |
| 5              | `Auditoria`                | Registrar `CREATE` sobre `Asignacion` y `UPDATE` sobre `Bien` (quién, cuándo, valores antes/después).                |
| 6 _(opcional)_ | `Remito` + `RemitoDetalle` | Si hay comprobante administrativo: crear remito `PENDIENTE`, detalle `ASIGNACION`, y confirmarlo.                    |

**Regla clave:** no existe reasignación directa. Si el bien ya tiene una asignación vigente → `400` ("Debe devolverse primero").

---

### 2. Retirada / Devolución de un Bien Patrimonial

| Paso           | Modelo                     | Qué se hace                                                                                       |
| -------------- | -------------------------- | ------------------------------------------------------------------------------------------------- |
| 1              | `Asignacion`               | Verificar que exista asignación vigente para ese bien (`fechaHasta IS NULL`).                     |
| 2              | `Asignacion`               | Finalizarla (`fechaHasta = fecha de devolución`).                                                 |
| 3              | `Bien`                     | Actualizar `estado = DISPONIBLE` (mantiene su ubicación actual o la nueva si retorna a depósito). |
| 4              | `MovimientoBien`           | Registrar movimiento tipo `DEVOLUCION` con ubicación anterior y nueva.                            |
| 5              | `Auditoria`                | Registrar `FINALIZAR` sobre `Asignacion` y `UPDATE` sobre `Bien`.                                 |
| 6 _(opcional)_ | `Remito` + `RemitoDetalle` | Si hay comprobante: crear remito con detalle `DEVOLUCION` y confirmarlo.                          |

---

### 3. Entrega de un Insumo / Consumible (ej. tóner, librería)

| Paso | Modelo                | Qué se hace                                                                                                                                      |
| ---- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | `RemitoInsumo`        | Crear cabecera `PENDIENTE` con emisor/receptor.                                                                                                  |
| 2    | `RemitoInsumoDetalle` | Agregar renglón: insumo, cantidad > 0, tipo `ENTREGA`, ubicación anterior y **exactamente un** destinatario XOR (Empleado, Oficina o Dirección). |
| 3    | `RemitoInsumo`        | Confirmar remito (`CONFIRMADO`).                                                                                                                 |
| 4    | `StockInsumo`         | Descontar cantidad del saldo en la ubicación origen (bloqueo `FOR UPDATE`, validar stock suficiente).                                            |
| 5    | `MovimientoInsumo`    | Registrar asiento histórico tipo `ENTREGA` con cantidad, ubicaciones y destinatario.                                                             |
| 6    | `Auditoria`           | Registrar acciones de creación/confirmación sobre `RemitoInsumo` y detalle.                                                                      |

**No usa `Asignacion`.** Los insumos son fungibles por cantidad, no unidades serializadas con responsabilidad patrimonial individual.

---

### 4. Retirada / Consumo de un Insumo / Consumible

Mismo camino que la entrega, pero con tipo de operación `ENTREGA` (o `DEVOLUCION` si se devuelve stock al almacén). El impacto siempre pasa por confirmación de `RemitoInsumo` → actualización de `StockInsumo` → `MovimientoInsumo`.

---

### Tabla rápida: ¿qué modelo usa qué?

| Modelo                                 | Bien Patrimonial          | Insumo / Consumible                      |
| -------------------------------------- | ------------------------- | ---------------------------------------- |
| `Asignacion`                           | ✅ Sí                     | ❌ No                                    |
| `Bien`                                 | ✅ Sí                     | ❌ No                                    |
| `MovimientoBien`                       | ✅ Sí                     | ❌ No                                    |
| `StockInsumo`                          | ❌ No                     | ✅ Sí                                    |
| `MovimientoInsumo`                     | ❌ No                     | ✅ Sí                                    |
| `Remito` / `RemitoDetalle`             | ✅ Opcional (comprobante) | ❌ No                                    |
| `RemitoInsumo` / `RemitoInsumoDetalle` | ❌ No                     | ✅ Sí (documento obligatorio para stock) |
| `Auditoria`                            | ✅ Sí                     | ✅ Sí                                    |

**En una línea:**

- **Bien:** `Asignacion` → `Bien` → `MovimientoBien` → `Auditoria` (opcional `Remito`).
- **Insumo:** `RemitoInsumo` + `RemitoInsumoDetalle` → `StockInsumo` → `MovimientoInsumo` → `Auditoria`.
