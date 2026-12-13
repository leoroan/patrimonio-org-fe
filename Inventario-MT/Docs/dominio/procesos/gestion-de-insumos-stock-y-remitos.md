# Proceso: Gestión de Insumos, Stock y Remitos de Insumos

## 1. Objetivo del proceso
Administrar de punta a punta el inventario de artículos consumibles y fungibles (`Insumo`), controlando sus existencias físicas por ubicación (`StockInsumo`), formalizando ingresos, entregas, traslados, devoluciones y bajas mediante comprobantes específicos (`RemitoInsumo` y `RemitoInsumoDetalle`), permitiendo ajustes de conteo físico justificados y garantizando trazabilidad histórica inmutable en `MovimientoInsumo` y `Auditoria`.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Insumo` | Ficha maestra del consumible (`codigo`, `nombre`, `unidadMedida`, `tipoInsumo`, `stockMinimo`). | **Definido** + **Implementado** |
| `Ubicacion` | Espacio físico (`DEPOSITO`, `OFICINA`, `EDIFICIO`) donde se aloja cada saldo de stock. | **Implementado** |
| `StockInsumo` | Saldo físico actual (`cantidad >= 0`) único por `(insumoId, ubicacionId)`. Protegido contra edición directa y bloqueado con `LOCK.UPDATE` en cada operación. | **Definido** + **Implementado** |
| `RemitoInsumo` | Cabecera documental del movimiento de insumos (`PENDIENTE` → `CONFIRMADO` \| `ANULADO`), con `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId` y `remitoProveedor`. | **Definido** + **Implementado** |
| `RemitoInsumoDetalle` | Renglón cuantitativo (`cantidad > 0`) por `insumoId` y `tipoOperacion` (`INGRESO`, `ENTREGA`, `TRASLADO`, `DEVOLUCION`, `BAJA`), ubicaciones y destinatario de entrega. | **Definido** + **Implementado** |
| `MovimientoInsumo` | Bitácora histórica **inmutable** de variaciones de stock (incluyendo `AJUSTE_POSITIVO` y `AJUSTE_NEGATIVO`), excluida de doble auditoría en `NON_AUDITED_MODELS`. | **Definido** + **Implementado** |
| `Empleado` / `Oficina` / `Direccion` | Destinatarios posibles (regla XOR) en operaciones de `ENTREGA` de insumos, y `Empleado` operador responsable del movimiento. | **Implementado** |
| `OrdenCompra` | Respaldo contractual opcional en ingresos de stock. | **Implementado** |
| `Auditoria` | Evidencia técnica de emisión, modificación, confirmación, anulación y ajustes de inventario. | **Definido** + **Implementado** |

---

## 3. Secuencia lógica de intervención

### A. Circuito documental vía `RemitoInsumo`
1. **Emisión en estado `PENDIENTE`**:
   - Crear `RemitoInsumo` (`POST /api/remitoinsumo/nuevo`), pudiendo enviar los renglones `detalles` inline en la misma transacción o agregarlos/editarlos posteriormente mediante `/api/remitoinsumodetalle` mientras la cabecera permanezca `PENDIENTE`. **[Implementado]**
   - En esta etapa **aún no se modifica `StockInsumo`** ni se generan asientos en `MovimientoInsumo`. **[Implementado]**
2. **Confirmación transaccional (`PUT /api/remitoinsumo/:id/confirmar`)**:
   - Bloquear cabecera `RemitoInsumo` y sus `RemitoInsumoDetalle` con `LOCK.UPDATE`, validando estado `PENDIENTE`, al menos un renglón y la coherencia de cada detalle. **[Implementado]**
   - Resolver el `empleadoId` responsable (`resolveMovimientoEmpleadoId`: operador autenticado o `empleadoEmisorId`/`empleadoReceptorId`). **[Implementado]**
   - Por cada detalle:
     - En `ENTREGA`, `TRASLADO` y `BAJA`: bloquear `StockInsumo` en `ubicacionAnteriorId` (`LOCK.UPDATE`), verificar `stock.cantidad >= detalle.cantidad` (abortando toda la transacción con `400 BadRequest` si falta stock) y descontar `detalle.cantidad`. **[Implementado]**
     - En `INGRESO`, `TRASLADO` y `DEVOLUCION`: obtener o inicializar con `0` y bloquear `StockInsumo` en `ubicacionNuevaId` (`LOCK.UPDATE`) e incrementar `detalle.cantidad`. **[Implementado]**
     - Insertar el registro inmutable en `MovimientoInsumo`. **[Implementado]**
   - Cambiar `RemitoInsumo.estado` a `CONFIRMADO` y registrar `Auditoria` (`accion: "CONFIRMAR"`). **[Implementado]**
3. **Anulación (`PUT /api/remitoinsumo/:id/anular`)**:
   - Permitida únicamente desde `PENDIENTE` informando `motivoAnulacion` obligatorio; pasa a `ANULADO` sin tocar stock y registra `Auditoria` (`accion: "ANULAR"`). **[Implementado]**

### B. Circuito excepcional de ajuste de inventario (`POST /api/stockinsumo/ajustar`)
1. Validar `insumoId`, `ubicacionId`, `tipoAjuste` (`AJUSTE_POSITIVO` o `AJUSTE_NEGATIVO`), `cantidad > 0`, `motivo` obligatorio y `empleadoId` responsable. **[Implementado]**
2. Bloquear o inicializar `StockInsumo` (`LOCK.UPDATE`); si es `AJUSTE_NEGATIVO`, verificar saldo suficiente. **[Implementado]**
3. Actualizar `StockInsumo.cantidad`, crear `MovimientoInsumo` con `descripcion = motivo` y registrar `Auditoria` (`accion: tipoAjuste`). **[Implementado]**

### C. Monitoreo de reposición y consultas
- `GET /api/stockinsumo/bajo-minimo`: lista todos los saldos donde `cantidad <= insumo.stockMinimo` para insumos activos con `stockMinimo > 0`. **[Implementado]**
- `GET /api/movimientoinsumo/insumo/:insumoId`, `/tipo/:tipoMovimiento`, `/remito-insumo/:remitoInsumoId`: consulta del kardex histórico inmutable. **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Prohibición de CRUD directo sobre `StockInsumo` y `MovimientoInsumo`**:
  - `StockinsumoService` bloquea `create`, `update`, `delete` y `restore` directos con `400 BadRequest`; el saldo solo cambia por confirmación de `RemitoInsumo` o `POST /api/stockinsumo/ajustar`. **[Definido]** + **[Implementado]**
  - `MovimientoInsumo` bloquea `beforeUpdate` y `beforeDestroy` en el modelo y expone únicamente rutas `GET`. **[Definido]** + **[Implementado]**
- **No negatividad física del stock**: `StockInsumo.cantidad` es `INTEGER.UNSIGNED NOT NULL DEFAULT 0` con `CHECK chk_stocks_insumos_cantidad_no_negativa` (`cantidad >= 0`) y validación previa en servicio bajo `LOCK.UPDATE`. **[Implementado]**
- **Matriz de coherencia por `tipoOperacion` en `RemitoInsumoDetalle` (Modelo + `CHECK chk_remito_insumo_detalles_coherencia`)**:
  - `cantidad > 0` en todos los casos. **[Implementado]**
  - `INGRESO`: `ubicacionNuevaId` obligatoria, `ubicacionAnteriorId` nula y sin destinatarios de consumo. **[Implementado]**
  - `TRASLADO`: `ubicacionAnteriorId` y `ubicacionNuevaId` obligatorias y distintas entre sí, sin destinatarios de consumo. **[Implementado]**
  - `ENTREGA`: `ubicacionAnteriorId` obligatoria, `ubicacionNuevaId` nula y **exactamente un destinatario** (`(empleado_destino_id IS NOT NULL) + (oficina_destino_id IS NOT NULL) + (direccion_destino_id IS NOT NULL) = 1`). **[Implementado]**
  - `DEVOLUCION`: `ubicacionNuevaId` obligatoria, `ubicacionAnteriorId` nula y hasta un destinatario de referencia de devolución. **[Implementado]**
  - `BAJA`: `ubicacionAnteriorId` obligatoria, `ubicacionNuevaId` nula y sin destinatarios de consumo. **[Implementado]**
- **Bloqueo de edición de detalles fuera de `PENDIENTE`**: `RemitoinsumodetalleService` (`create`, `update`, `delete`) bloquea con `LOCK.UPDATE` el `RemitoInsumo` padre y rechaza mutaciones si su estado no es `PENDIENTE`. **[Implementado]**

---

## 5. Información que debería registrarse

- `RemitoInsumo`: `numero`, `fecha`, `estado`, `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId`, `remitoProveedor`, `motivoAnulacion`, `observaciones`. **[Implementado]**
- `RemitoInsumoDetalle`: `remitoInsumoId`, `insumoId`, `tipoOperacion`, `cantidad`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoDestinoId`, `oficinaDestinoId`, `direccionDestinoId`, `observaciones`. **[Implementado]**
- `StockInsumo`: `insumoId`, `ubicacionId`, `cantidad`. **[Implementado]**
- `MovimientoInsumo`: `insumoId`, `remitoInsumoId`, `remitoInsumoDetalleId`, `ordenCompraId`, `empleadoId`, `tipoMovimiento`, `cantidad`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoDestinoId`, `oficinaDestinoId`, `direccionDestinoId`, `fecha`, `descripcion`. **[Implementado]**
- `Auditoria`: registro técnico de la operación ejecutada por el usuario autenticado. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

1. **En `RemitoinsumoService.confirmar`**: bloqueo `FOR UPDATE` de `RemitoInsumo` y `RemitoInsumoDetalle` → bloqueo/actualización de todos los `StockInsumo` afectados → inserción de todos los `MovimientoInsumo` → transición a `CONFIRMADO` → inserción en `Auditoria` (`CONFIRMAR`). Si cualquier renglón carece de stock suficiente, se revierte íntegramente toda la transacción. **[Implementado]**
2. **En `StockinsumoService.ajustarStock`**: bloqueo/actualización de `StockInsumo` → inserción de `MovimientoInsumo` (`AJUSTE_POSITIVO` / `AJUSTE_NEGATIVO`) → inserción en `Auditoria`. **[Implementado]**
