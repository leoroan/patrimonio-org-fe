# Proceso: Baja de Bien

## 1. Objetivo del proceso
Retirar de forma definitiva y terminal un `Bien` del patrimonio operativo (estado `BAJA`), preservando toda su historia documental, asignaciones previas y movimientos sin eliminarlo físicamente de la base de datos.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Bien` | Transiciona su `estado` a `BAJA` (estado terminal) sin eliminar el registro (`deletedAt` se mantiene nulo salvo borrado lógico explícito). | **Definido** + **Implementado** (`Bien.darDeBaja()`, `BienService.darDeBaja()`) |
| `Asignacion` | Si existiera una asignación vigente, debe finalizarse antes o durante la baja. | **Propuesto** / **Pendiente de orquestación** |
| `AutorizacionUso` / `ComponenteBien` / `LineaMovilBien` | Vínculos vigentes (autorizaciones, componentes instalados, líneas móviles activas) que deben cerrarse o validarse al dar de baja. | **Propuesto** / **Pendiente de definición** |
| `Remito` / `RemitoDetalle` | Documenta formalmente la baja mediante `tipoOperacion = "BAJA"` (`estadoAnterior`, `estadoNuevo: "BAJA"`). | **Definido** + **Implementado** a nivel esquema |
| `MovimientoBien` | Registra el evento histórico terminal `BAJA`. | **Definido** / **Pendiente de orquestación** |
| `Auditoria` | Registra qué usuario ejecutó la baja y su motivo/valores. | **Definido** / **Pendiente de orquestación** |

---

## 3. Secuencia lógica de intervención

1. Verificar que el `Bien` exista y no se encuentre ya en estado `BAJA`. **[Implementado]** en `Bien.cambiarEstado("BAJA")`.
2. Verificar/cerrar vínculos activos del bien (`Asignacion` vigente, `ReparacionBien` abierta, `ComponenteBien` vigente, `AutorizacionUso` activa). **[Propuesto]** / **[Pendiente]**
3. Emitir/confirmar `Remito` y `RemitoDetalle` con `tipoOperacion = "BAJA"`, `estadoAnterior` y `estadoNuevo = "BAJA"`. **[Definido]** / **[Pendiente de orquestación]**
4. Ejecutar `bien.darDeBaja()`. **[Implementado]** en `BienService.darDeBaja()`.
5. Registrar `MovimientoBien` (`tipoMovimiento = "BAJA"`, `empleadoId`) y `Auditoria`. **[Definido]** / **[Pendiente de orquestación]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Estado terminal irreversible**: En `Bien.model.js`, `TRANSICIONES_VALIDAS[BAJA]` está vacío (`[]`); una vez en `BAJA`, el bien no puede volver a `DISPONIBLE`, `ASIGNADO` ni `EN_REPARACION`. **[Implementado]**
- **Prohibición de borrado físico**: `BienService.delete` rechaza `force = true` y `BienDAO.eliminarSiSinDependencias` impide eliminar si posee asignaciones, autorizaciones, detalles de remito, movimientos, componentes, reparaciones o líneas móviles. **[Implementado]**
- **Coherencia en `RemitoDetalle` para `BAJA`**: Exige `estadoAnterior` y `estadoNuevo` (`"BAJA"`), y prohíbe `asignacionAnteriorId` y `asignacionNuevaId` en el `CHECK chk_remito_detalles_coherencia`. **[Implementado]** *(Nota: esto implica que si el bien estaba asignado, la devolución/cierre de asignación debe ocurrir antes de documentar la `BAJA` en `RemitoDetalle`).*
- **Motivo y documentación formal de baja**: No existe un campo `motivoBaja` en `Bien` ni definición de si la baja exige obligatoriamente un `Remito` o una resolución/expediente. **[Pendiente]**

---

## 5. Información que debería registrarse

- `Bien`: `estado = "BAJA"`, `observaciones` (si aplica).
- `RemitoDetalle` (si aplica): `tipoOperacion: "BAJA"`, `estadoAnterior`, `estadoNuevo: "BAJA"`.
- `MovimientoBien`: `bienId`, `tipoMovimiento: "BAJA"`, `empleadoId`, `remitoId`/`remitoDetalleId` (si aplica), `fecha`, `descripcion`.
- `Auditoria`: `usuarioId`, `entidadTipo: "Bien"`, `accion: "BAJA"`, `valoresAnteriores`, `valoresNuevos`.

---

## 6. Operaciones dentro de una misma transacción

Deben ejecutarse en **una única transacción Sequelize**:
1. Cierre de vínculos vigentes que correspondan (asignaciones/autorizaciones/componentes). **[Propuesto]**
2. Actualización de `Bien.estado = "BAJA"`. **[Propuesto]**
3. Confirmación de `Remito` / `RemitoDetalle` (si aplica). **[Propuesto]**
4. Creación de `MovimientoBien` (`BAJA`). **[Propuesto]**
5. Creación de `Auditoria`. **[Propuesto]**

> **Estado actual en código (Backend)**: `BienService.darDeBaja` únicamente llama a `bien.darDeBaja()`, sin cerrar asignaciones/autorizaciones ni generar `Remito`, `MovimientoBien` o `Auditoria`.

---

## 7. Invariante de solo lectura post-baja (FE implementado / BE pendiente)

Una vez que un `Bien` alcanza el estado terminal `BAJA`, debe comportarse como **estrictamente solo lectura** en todo el sistema para preservar la trazabilidad patrimonial:

### Estado en Frontend (**[Implementado]**)
- Confirmación reforzada de baja definitiva (`confirmBajaDefinitiva`, requiere escribir `BAJA`) tanto en Modo Clásico (`BienDetallePage`) como en Modo Fácil (`EasyAltasBajasPage`), con avisos explícitos de irreversibilidad.
- En Modo Clásico y Modo Fácil, un bien en `BAJA` queda solo lectura: se bloquean edición, borrado/restauración, nuevas asignaciones, autorizaciones de uso (alta/activación y selección desde `EmpleadoDetallePage`), instalación de componentes, apertura/gestión de reparaciones, alta/gestión de líneas móviles y edición de insumos compatibles desde la ficha del bien.

### Ajustes requeridos en Backend (**[Pendiente]** — responder `400 BadRequest`)
1. **`BienService.update` (`PUT /api/bien/:id`)**: rechazar cualquier modificación (incluido `ubicacionId`, `marcaId`, `modeloId`, `descripcion`) si `bien.estado === "BAJA"`.
2. **`BienService.delete` / `restore`**: rechazar borrado lógico o restauración si `bien.estado === "BAJA"`.
3. **`AutorizacionUsoService.create` y `activar`**: validar `bien.estado !== "BAJA"` (y evaluar bloquear también `EN_REPARACION`).
4. **`ReparacionBienService.create`, `iniciar` y `finalizar`**: validar `bien.estado !== "BAJA"`.
5. **`LineaMovilBienService.create` y `activar`**: validar `bien.estado !== "BAJA"`.
6. **`ComponenteBienService.create`**: validar que ni `bienPadre` ni `bienComponente` estén en estado `"BAJA"`.
7. **`BienService.darDeBaja` (`PUT /api/bien/:id/baja`)**: dentro de la misma transacción, bloquear si existen reparaciones abiertas (`PENDIENTE`/`EN_CURSO`) y cerrar o validar `AutorizacionUso`, `LineaMovilBien` y `ComponenteBien` vigentes, registrando `MovimientoBien` (`BAJA`) y `Auditoria`.
