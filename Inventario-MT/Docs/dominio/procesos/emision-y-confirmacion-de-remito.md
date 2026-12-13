# Proceso: Emisión, Confirmación y Anulación de Remito Patrimonial

## 1. Objetivo del proceso
Formalizar documentalmente una o más operaciones sobre **bienes patrimoniales individuales** (`ALTA`, `ASIGNACION`, `DEVOLUCION`, `TRASLADO`, `CAMBIO_ESTADO`, `BAJA`) mediante un comprobante `Remito` con ciclo de vida controlado (`PENDIENTE` → `CONFIRMADO` o `ANULADO`).

> **Frontera con insumos (Opción B)**: Este circuito aplica exclusivamente a unidades patrimoniales serializadas (`Bien`). Las operaciones cuantitativas sobre artículos fungibles (`INGRESO`, `ENTREGA`, `TRASLADO`, `DEVOLUCION`, `BAJA`) se tramitan mediante `RemitoInsumo` y `RemitoInsumoDetalle` (ver [Gestión de insumos, stock y remitos de insumos](./gestion-de-insumos-stock-y-remitos.md)).

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Remito` | Cabecera administrativa (`numero`, `fecha`, `estado`, `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId` opcional, `remitoProveedor` opcional, `motivoAnulacion`). Controla transiciones `PENDIENTE -> CONFIRMADO` y `PENDIENTE -> ANULADO`. | **Definido** + **Implementado** (`RemitoService` con `executeWithTraceability`) |
| `OrdenCompra` | Referencia contractual opcional (`ordenCompraId`) cuando el remito respalda altas originadas en una adquisición. | **Implementado** |
| `RemitoDetalle` | Detalla cada bien incluido y su operación (`tipoOperacion`), validando coherencia de campos anteriores/nuevos. | **Definido** + **Implementado** (modelo y CRUD) |
| `Bien` | Debe reflejar el impacto final en `estado` y `ubicacionId` al confirmarse el remito. | **Definido** / **Pendiente de orquestación desde `RemitoService.confirmar`** |
| `Asignacion` | Debe crearse o finalizarse al confirmarse detalles de `ASIGNACION` o `DEVOLUCION`. | **Definido** / **Pendiente de orquestación** |
| `MovimientoBien` | Debe generarse un registro inmutable por cada `RemitoDetalle` confirmado. | **Definido** / **Pendiente de orquestación desde `RemitoService.confirmar`** |
| `Auditoria` | Registra creación, edición, confirmación (`CONFIRMAR`) o anulación (`ANULAR`) del remito por parte del usuario. | **Implementado** en `RemitoService` |

---

## 3. Secuencia lógica de intervención

1. **Emisión en borrador (`PENDIENTE`)**:
   - Crear `Remito` en estado `PENDIENTE` (`RemitoService.create`), informando opcionalmente `ordenCompraId` y `remitoProveedor`. **[Implementado]**
   - Agregar uno o más `RemitoDetalle` (`RemitodetalleService.create`). **[Implementado]**
2. **Confirmación (`CONFIRMADO`)**:
   - Validar que `remito.estaPendiente` y que tenga al menos un `RemitoDetalle` (`remito.validarParaConfirmacion()`). **[Implementado]**
   - Ejecutar el impacto patrimonial de cada `RemitoDetalle` sobre `Bien`, `Asignacion` y `Ubicacion`. **[Definido]** / **[Pendiente de implementación]**
   - Transicionar `Remito.estado = "CONFIRMADO"`. **[Implementado]**
   - Generar `MovimientoBien` por cada detalle confirmado. **[Definido]** / **[Pendiente de implementación]**
   - Registrar `Auditoria` (`accion: "CONFIRMAR"`). **[Implementado]**
3. **Anulación (`ANULADO`)**:
   - Validar que `remito.estaPendiente` y que exista `motivoAnulacion` no vacío. **[Implementado]**
   - Transicionar `Remito.estado = "ANULADO"`. **[Implementado]**
   - Registrar `Auditoria` (`accion: "ANULAR"`). **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Edición restringida a `PENDIENTE`**: `RemitoService.update` solo permite modificar remitos en estado `PENDIENTE`. **[Implementado]**
- **Eliminación restringida**: `RemitoDAO.eliminarSiSinDependencias` impide eliminar remitos confirmados o con `detalles`/`movimientos` asociados. **[Implementado]**
- **Mínimo un detalle para confirmar**: `Remito.validarParaConfirmacion()` exige `detalles.length >= 1` y ejecuta `.validate()` sobre cada detalle. **[Implementado]**
- **Motivo obligatorio al anular**: `motivoRequeridoSiAnulado()` y `CHECK chk_remitos_motivo_anulacion` en BD exigen `motivoAnulacion` cuando `estado === "ANULADO"`. **[Implementado]**
- **Vínculo opcional con compras**: `ordenCompraId` (FK a `ordenes_compra`) y `remitoProveedor` (`STRING(80)`) permiten vincular remitos internos con documentación externa del proveedor. **[Implementado]**
- **Anulación de remitos ya confirmados**: `Remito.puedeAnularse` retorna `this.estaPendiente`, por lo que un remito `CONFIRMADO` **no puede anularse** directamente. **[Definido]** + **[Implementado]**
- **Regla arquitectónica sobre hooks**: La confirmación no debe ocultarse en hooks de Sequelize; debe coordinarse explícitamente en la capa de servicios. **[Definido]**

---

## 5. Información que debería registrarse

- `Remito`: `numero`, `fecha`, `estado`, `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId` (opcional), `remitoProveedor` (opcional), `motivoAnulacion` (si anulado), `observaciones`. **[Implementado]**
- `RemitoDetalle`: `remitoId`, `bienId`, `tipoOperacion`, `asignacionAnteriorId`/`Nueva`, `ubicacionAnteriorId`/`Nueva`, `estadoAnterior`/`Nuevo`. **[Implementado]**
- `MovimientoBien`: un registro por cada `RemitoDetalle` al confirmar, referenciando `remitoId` y `remitoDetalleId`. **[Pendiente de orquestación]**
- `Auditoria`: registro de `CREATE`, `UPDATE`, `DELETE`, `CONFIRMAR` o `ANULAR`. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

- Actualmente `RemitoService.confirmar` y `RemitoService.anular` ejecutan dentro de `executeWithTraceability` la validación/transición de `Remito` junto con el registro en `Auditoria`. **[Implementado]**
- La extensión futura de `RemitoService.confirmar` deberá incorporar dentro de esa misma transacción la actualización de `Bien` / `Asignacion` y la inserción de `MovimientoBien`. **[Propuesto]**
