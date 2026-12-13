# Proceso: Traslado de Bien

## 1. Objetivo del proceso
Registrar el desplazamiento físico de un `Bien` desde una `Ubicacion` origen hacia una `Ubicacion` destino distinta, manteniendo actualizada su localización actual y su historial cronológico.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Bien` | Mantiene la `ubicacionId` física actual del bien. | **Implementado** |
| `Ubicacion` | Provee la `ubicacionAnteriorId` y valida la `ubicacionNuevaId` destino. | **Implementado** |
| `Remito` / `RemitoDetalle` | Documenta el traslado (`tipoOperacion = "TRASLADO"`) con `ubicacionAnteriorId` y `ubicacionNuevaId` cuando requiere respaldo documental. | **Definido** / **Implementado** a nivel esquema |
| `MovimientoBien` | Registra el evento histórico `TRASLADO` con `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoId` y `remitoId` opcional. | **Definido** / Sin generación automática |
| `Auditoria` | Registra la acción técnica del usuario que ejecutó el traslado en el sistema. | **Definido** / Sin invocación |

---

## 3. Secuencia lógica de intervención

1. Validar que el `Bien` exista, no esté dado de baja (`!bien.estaDeBaja`) y que `ubicacionNuevaId` exista, esté activa y sea distinta de `bien.ubicacionId`. **[Propuesto]**
2. Si el traslado requiere respaldo documental, emitir/confirmar `Remito` y `RemitoDetalle` (`tipoOperacion = "TRASLADO"`). **[Definido]** / **[Pendiente de orquestación]**
3. Actualizar `Bien.ubicacionId = ubicacionNuevaId` (sin usar setters directos fuera de servicio). **[Definido]** / **[Pendiente de orquestación]**
4. Registrar `MovimientoBien` (`tipoMovimiento = "TRASLADO"`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoId`, `remitoId`/`remitoDetalleId` si aplica). **[Definido]** / **[Pendiente de orquestación]**
5. Registrar evento en `Auditoria`. **[Definido]** / **[Pendiente de orquestación]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Prohibición de modificar ubicación fuera de operaciones controladas**: La documentación establece que los cambios de ubicación deben ejecutarse a través de los servicios y operaciones documentadas, no mediante llamadas directas a `setUbicacion()`. **[Definido]** *(Nota: hoy `BienService.update` permite modificar `ubicacionId` directamente porque está en `Bien.camposEditables`).*
- **Coherencia en `RemitoDetalle` para `TRASLADO`**: El modelo y el `CHECK` en BD exigen `ubicacionAnteriorId IS NOT NULL`, `ubicacionNuevaId IS NOT NULL` y `ubicacionAnteriorId <> ubicacionNuevaId`. **[Implementado]**
- **Opcionalidad de `Remito`**: La documentación aclara que no todo `MovimientoBien` requiere un `Remito` (ej. movimientos internos menores sin documentación administrativa). **[Definido]**
- **Traslado de bienes con componentes (`ComponenteBien`)**: No está definido si trasladar un `Bien` padre debe trasladar automáticamente sus bienes componentes vigentes o exigir validación previa. **[Pendiente]**
- **Traslado de un bien `EN_REPARACION`**: No está definido si se permite o bloquea el traslado mientras el bien está en reparación. **[Pendiente]**

---

## 5. Información que debería registrarse

- En `Bien`: actualización de `ubicacionId`.
- En `RemitoDetalle` (si aplica): `tipoOperacion: "TRASLADO"`, `ubicacionAnteriorId`, `ubicacionNuevaId`.
- En `MovimientoBien`: `bienId`, `tipoMovimiento: "TRASLADO"`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoId`, `remitoId`/`remitoDetalleId` (opcional), `fecha`, `descripcion`.
- En `Auditoria`: `usuarioId`, entidad `Bien`, valores anteriores/nuevos.

---

## 6. Operaciones dentro de una misma transacción

Deben ejecutarse en **una única transacción Sequelize**:
1. Actualización de `Bien.ubicacionId`. **[Propuesto]**
2. Confirmación de `Remito` / `RemitoDetalle` (si aplica). **[Propuesto]**
3. Creación de `MovimientoBien` (`TRASLADO`). **[Propuesto]**
4. Creación de `Auditoria`. **[Propuesto]**

> **Estado actual en código**: No existe un endpoint o servicio específico de traslado. `BienService.update` actualiza `ubicacionId` directamente sin registrar `MovimientoBien` ni `Auditoria`.
