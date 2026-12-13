# Proceso: Asignación y Devolución de Bienes

## 1. Objetivo del proceso
- **Asignación (`ASIGNACION`)**: Entregar un bien disponible bajo responsabilidad patrimonial de un único destinatario (`Empleado`, `Oficina` o `Direccion`), actualizar su localización física (`Bien.ubicacionId`) de forma determinística y documentar la entrega.
- **Devolución (`DEVOLUCION`)**: Finalizar la asignación vigente de un bien, retornándolo a estado `DISPONIBLE` y actualizando opcionalmente su localización física (por ejemplo, de regreso a un depósito/resguardo).

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Bien` | Verifica disponibilidad (`puedeSerAsignado()`), actualiza `estado` (`DISPONIBLE` ↔ `ASIGNADO`) y `ubicacionId` hacia la ubicación física resuelta o indicada. | **Definido** / **Implementado** (actualizado desde `AsignacionService`) |
| `Asignacion` | Registra el período de responsabilidad (`fechaDesde`, `fechaHasta`) hacia exactamente un destinatario (`empleadoId`, `oficinaId` o `direccionId`). Valida destinatario activo, impide reasignación directa y sincroniza `Bien`. | **Definido** / **Implementado** (orquestado en `AsignacionService`) |
| `Empleado` / `Oficina` / `Direccion` | Destinatario válido de la asignación (debe estar activo). Sus endpoints anidados (`POST /:id/asignaciones`) delegan en `AsignacionService.create`. | **Implementado** |
| `AdscripcionEmpleado` / `Ubicacion` | Permiten deducir y validar la ubicación física activa del bien cuando se asigna a un `Empleado` o `Oficina`, o validar `ubicacionNuevaId` explícito. | **Implementado** |
| `Remito` / `RemitoDetalle` | Respalda documentalmente la entrega (`ASIGNACION`) o devolución (`DEVOLUCION`), guardando `asignacionAnteriorId` y `asignacionNuevaId`. | **Definido** / **Implementado** a nivel esquema (orquestación de confirmación pendiente) |
| `MovimientoBien` | Registra el evento histórico inmutable (`ASIGNACION` o `DEVOLUCION`), con `ubicacionAnteriorId`, `ubicacionNuevaId` y empleado ejecutor/responsable. | **Definido** / **Implementado** (generado automáticamente en `AsignacionService.create` y `.finalizar`) |
| `Auditoria` | Registra qué usuario ejecutó la operación en el sistema, sobre `Asignacion` y sobre `Bien`. | **Definido** / **Implementado** (invocado desde `AsignacionService`) |

---

## 3. Secuencia lógica de intervención

### A. Circuito de Asignación (`ASIGNACION`)
1. Verificar que el `Bien` exista y esté en estado `DISPONIBLE` (`bien.puedeSerAsignado()`). **[Definido]** / **[Implementado]** en `AsignacionService.create`.
2. Verificar que no exista una `Asignacion` vigente para el bien. Si existe → **`400` ("El bien ya tiene una asignación vigente. Debe devolverse primero")**. No se permite reasignación directa. **[Definido]** / **[Implementado]** en `AsignacionService.create`.
3. Verificar que exista exactamente un destinatario activo (`Empleado`, `Oficina` o `Direccion`). **[Definido]** / **[Implementado]** en `AsignacionService.create`.
4. Resolver y validar `ubicacionDestinoId` (política estricta — `400 BadRequest` si no puede deducirse ni se indicó `ubicacionNuevaId` / alias `ubicacionId`):
   - Si el solicitante envía `ubicacionNuevaId` (o alias `ubicacionId`), se valida que sea un entero positivo y que `Ubicacion` exista y esté activa (`estaActiva()`). Tiene prioridad sobre la deducción automática.
   - Si **no** se envía `ubicacionNuevaId`:
     - **Destinatario `Empleado`**: se busca su `AdscripcionEmpleado` vigente (`buscarVigentePorEmpleado`). Debe existir, poseer `oficinaId`, la `Oficina` debe estar activa y tener `ubicacionId`, y la `Ubicacion` física debe estar activa → `ubicacionDestinoId = ubicacion.id`. Si falta cualquiera de esos eslabones → **`400 BadRequest`** indicando que se asigne oficina al empleado o se envíe `ubicacionNuevaId`.
     - **Destinatario `Oficina`**: la `Oficina` debe poseer `ubicacionId` y su `Ubicacion` física debe estar activa → `ubicacionDestinoId = ubicacion.id`. En caso contrario → **`400 BadRequest`**.
     - **Destinatario `Direccion`**: una dirección no posee ubicación física única; sin `ubicacionNuevaId` → **`400 BadRequest` ("La dirección destinataria no posee una ubicación física única. Indique 'ubicacionNuevaId' para registrar dónde se encontrará el bien")**.
   **[Definido]** / **[Implementado]** en `AsignacionService.create`.
5. Emitir `Remito` (`PENDIENTE`) con `empleadoEmisorId` y `empleadoReceptorId` (cuando corresponda) y `RemitoDetalle` (`tipoOperacion = "ASIGNACION"`). **[Definido]** / **[Pendiente de orquestación]**
6. Crear `Asignacion` vigente (`fechaHasta: null`). **[Implementado]** en `AsignacionService.create`.
7. Actualizar `Bien.estado = "ASIGNADO"` y `Bien.ubicacionId = ubicacionDestinoId`. **[Implementado]** en `AsignacionService.create`.
8. Registrar `MovimientoBien` (`tipoMovimiento: "ASIGNACION"`, con `ubicacionAnteriorId` previo del bien y `ubicacionNuevaId = bien.ubicacionId`). **[Implementado]** en `AsignacionService.create`.
9. Registrar `Auditoria` sobre `Asignacion` (`CREATE`) y sobre `Bien` (`UPDATE`). **[Implementado]** en `AsignacionService.create`.
10. (Opcional/pendiente) Confirmar el `Remito` para dejar rastro documental. **[Definido]** / **[Pendiente de orquestación]** en `RemitoService.confirmar`.

### B. Circuito de Devolución (`DEVOLUCION`)
1. Verificar que la `Asignacion` exista y esté vigente (`fechaHasta IS NULL`). **[Definido]** / **[Implementado]** en `AsignacionService.finalizar`.
2. Si se envía opcionalmente `ubicacionNuevaId` (o alias `ubicacionId`) en `PUT /api/asignacion/:id/finalizar` (por ejemplo, retorno del bien a un `Deposito`), validar que sea un entero positivo y que la `Ubicacion` exista y esté activa (`estaActiva()`). **[Implementado]** en `AsignacionService.finalizar`.
3. (Opcional/pendiente) Emitir/confirmar `Remito` + `RemitoDetalle` (`tipoOperacion = "DEVOLUCION"`). **[Definido]** / **[Pendiente de orquestación]**
4. Actualizar `Bien.estado = "DISPONIBLE"` y, si se indicó `ubicacionNuevaId`, actualizar `Bien.ubicacionId` a la nueva ubicación (si no se envía `ubicacionNuevaId`, el bien conserva su `ubicacionId` actual por compatibilidad retroactiva). **[Implementado]** en `AsignacionService.finalizar`.
5. Registrar `MovimientoBien` (`tipoMovimiento: "DEVOLUCION"`, con `ubicacionAnteriorId = valoresAnterioresBien.ubicacionId` y `ubicacionNuevaId = bien.ubicacionId`). **[Implementado]** en `AsignacionService.finalizar`.
6. Registrar `Auditoria` sobre `Asignacion` (`FINALIZAR`) y sobre `Bien` (`UPDATE`). **[Implementado]** en `AsignacionService.finalizar`.
7. Al finalizar, se puede enviar `observaciones` en el cuerpo de la solicitud; se graba en el campo `observaciones` de la `Asignacion` con prefijo de origen (`[EMPLEADO]`, `[OFICINA]` o `[DIRECCION]`) según el destinatario de la asignación. **[Implementado]** en `AsignacionService.finalizar`.

---

## 4. Validaciones y reglas de negocio aplicables

- **Unicidad de destinatario**: `Asignacion` exige exactamente uno entre `empleadoId`, `oficinaId` o `direccionId` (`CHECK chk_asignaciones_un_destinatario` + validación previa en `AsignacionService.create`). **[Definido]** + **[Implementado]**
- **Una sola asignación vigente por bien**: El índice único funcional `uq_asignaciones_bien_vigente` impide en BD dos asignaciones con `fecha_hasta IS NULL` para el mismo bien. **[Definido]** + **[Implementado]**
- **Coherencia en `RemitoDetalle`**:
  - Para `ASIGNACION`: exige `asignacionNuevaId`; prohíbe `asignacionAnteriorId` (el `CHECK` en BD valida `asignacion_nueva_id IS NOT NULL` y `asignacion_anterior_id IS NULL`). **[Implementado]**
  - Para `DEVOLUCION`: exige `asignacionAnteriorId` y prohíbe `asignacionNuevaId`. **[Implementado]**
- **Reasignación directa sin devolución previa**: `AsignacionService` impide la reasignación directa con **`400` ("El bien ya tiene una asignación vigente. Debe devolverse primero")**. **[Definido]** + **[Implementado]**
- **Resolución obligatoria de ubicación física al asignar**:
  - `Empleado`: deduce desde `AdscripcionEmpleado` vigente → `Oficina` activa → `Ubicacion` activa, salvo override explícito con `ubicacionNuevaId` activa. Si no puede deducirse ni se indicó `ubicacionNuevaId` → `400 BadRequest`. **[Definido]** + **[Implementado]**
  - `Oficina`: deduce desde `Oficina.ubicacionId` activa, salvo override explícito con `ubicacionNuevaId` activa. **[Definido]** + **[Implementado]**
  - `Direccion`: exige `ubicacionNuevaId` activa obligatoriamente (`400 BadRequest` si se omite). **[Definido]** + **[Implementado]**
- **Consistencia en rutas anidadas**: `POST /api/empleado/:id/asignaciones`, `POST /api/oficina/:id/asignaciones` y `POST /api/direccion/:id/asignaciones` delegan en `AsignacionService.create` dentro de la misma transacción, aplicando idénticas validaciones de disponibilidad, ubicación, transición de estado, `MovimientoBien` y `Auditoria`. **[Definido]** + **[Implementado]**
- **Bloqueo de cambio de estado desde `ASIGNADO`**: `BienService.cambiarEstado`, `BienService.update` y `BienService.darDeBaja` impiden pasar un bien de `ASIGNADO` a `DISPONIBLE`, `EN_REPARACION` o `BAJA` mientras exista una `Asignacion` vigente. Debe devolverse primero mediante `AsignacionService.finalizar`. **[Definido]** + **[Implementado]**

---

## 5. Información que debería registrarse

- `Asignacion`: `bienId`, destinatario único, `fechaDesde`, `fechaHasta` (al devolver), `observaciones`.
- `RemitoDetalle`: `tipoOperacion`, `asignacionAnteriorId`/`Nueva`, `ubicacionAnteriorId`/`Nueva`, `estadoAnterior`, `estadoNuevo`.
- `MovimientoBien`: `bienId`, `remitoId`, `remitoDetalleId`, `empleadoId`, `tipoMovimiento`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `fecha`.
- `Auditoria`: `usuarioId`, entidad afectada, acción, valores anteriores/nuevos.

---

## 6. Operaciones dentro de una misma transacción

Deben ejecutarse en **una única transacción Sequelize**:
- Creación/finalización de `Asignacion`.
- Actualización de `Bien` (`estado` y `ubicacionId`).
- Actualización/confirmación de `Remito` y `RemitoDetalle`.
- Creación de `MovimientoBien`.
- Creación de `Auditoria`.

> **Estado actual en código**: `AsignacionService` orquesta en una sola transacción la creación/finalización de `Asignacion`, la actualización de `Bien` (`estado` y `ubicacionId`), la creación de `MovimientoBien` y el registro de `Auditoria` (sobre `Asignacion` y `Bien`). Los endpoints anidados `POST /api/empleado/:id/asignaciones`, `POST /api/oficina/:id/asignaciones` y `POST /api/direccion/:id/asignaciones` están habilitados y delegan transaccionalmente en `AsignacionService.create`.
