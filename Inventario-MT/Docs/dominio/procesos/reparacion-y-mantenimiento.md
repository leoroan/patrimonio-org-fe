# Proceso: Reparación y Mantenimiento de Bienes

## 1. Objetivo del proceso
Registrar y hacer seguimiento de las intervenciones técnicas o de mantenimiento realizadas sobre un `Bien`, vinculando técnicos internos o proveedores externos y facilitando la consulta de insumos compatibles del equipo.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `ReparacionBien` | Administra la orden/registro de reparación (`PENDIENTE`, `EN_CURSO`, `FINALIZADA`, `CANCELADA`), motivo, diagnóstico, trabajo realizado, técnico, proveedor catalogado (`proveedorId`) o texto libre (`proveedor`), costo y fechas. | **Definido** + **Implementado** (modelo y `ReparacionbienService`) |
| `Proveedor` | Identifica opcionalmente al taller o empresa proveedora registrada en el catálogo (`as: "proveedorRegistrado"`). | **Implementado** |
| `Bien` | Refleja el estado `EN_REPARACION` mientras la intervención está activa y expone sus insumos compatibles según su `modeloId` (`GET /api/bien/:id/insumos-compatibles`). | **Implementado** (consulta de compatibles y estados individuales) |
| `Empleado` | Actúa opcionalmente como `tecnicoId` responsable de la reparación. | **Implementado** |
| `MovimientoBien` | Registra los hitos históricos (`CAMBIO_ESTADO`) cuando se cambia el estado del bien. | **Implementado** en `BienService.cambiarEstado` / **Pendiente de coordinación automática desde `ReparacionbienService`** |
| `Auditoria` | Registra quién abrió, actualizó, inició, finalizó o canceló la reparación. | **Implementado** vía `executeWithTraceability` |

---

## 3. Secuencia lógica de intervención

1. **Consulta previa de consumibles/repuestos compatibles (opcional)**:
   - Si el equipo posee `modeloId` (ej. impresora), consultar `GET /api/bien/:id/insumos-compatibles` para verificar tóners, cartuchos o accesorios compatibles y su stock disponible por ubicación. **[Implementado]**
2. **Ingreso a reparación (`PENDIENTE`)**:
   - Crear `ReparacionBien` en estado `PENDIENTE` con `motivo`, `fechaIngreso` y opcionalmente `tecnicoId`, `proveedorId` y/o `proveedor` (`ReparacionbienService.create`). **[Implementado]**
   - Cambiar `Bien.estado` a `EN_REPARACION`. **[Definido]** / **[Pendiente de orquestación conjunta]**
3. **Inicio de diagnóstico/trabajo (`EN_CURSO`)**:
   - Ejecutar `ReparacionbienService.iniciar(id, diagnostico)` registrando `Auditoria`. **[Implementado]**
4. **Finalización (`FINALIZADA`) o Cancelación (`CANCELADA`)**:
   - Ejecutar `ReparacionbienService.finalizar(id, datos)` o `cancelar(id, observaciones, fecha)` registrando `Auditoria`. **[Implementado]**
   - Actualizar `Bien.estado` al estado operativo resultante (`DISPONIBLE`, `ASIGNADO` o `BAJA`). **[Pendiente de definición exacta de orquestación]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Bloqueo de asignación durante reparación**: Mientras un bien está en `EN_REPARACION`, `Bien.puedeSerAsignado()` retorna `false`. **[Definido]** + **[Implementado]**
- **Doble modalidad de proveedor no disruptiva**:
  - `proveedorId` (`INTEGER.UNSIGNED`, nullable, FK → `proveedores(id)`, alias `proveedorRegistrado`) permite vincular proveedores formales del catálogo. **[Implementado]**
  - `proveedor` (`STRING(150)`, nullable) se conserva para registrar talleres ocasionales no dados de alta en el padrón de proveedores. **[Implementado]**
- **Transiciones válidas de `ReparacionBien`**:
  - `update()` solo permitido si `estaAbierta` (`PENDIENTE` o `EN_CURSO`). **[Implementado]**
  - `iniciar()` solo desde `PENDIENTE`. **[Implementado]**
  - `finalizar()` y `cancelar()` solo si `estaAbierta`. **[Implementado]**
- **Coherencia de fechas y costo**: `CHECK` en BD `fecha_finalizacion >= fecha_ingreso` y `costo >= 0`. **[Implementado]**

---

## 5. Información que debería registrarse

- `ReparacionBien`: `bienId`, `tecnicoId` (opcional), `proveedorId` (opcional), `proveedor` (opcional), `fechaIngreso`, `fechaFinalizacion`, `motivo`, `diagnostico`, `trabajoRealizado`, `costo`, `estado`, `observaciones`. **[Implementado]**
- `Auditoria`: registro transaccional de `CREATE`, `UPDATE`, `INICIAR`, `FINALIZAR` o `CANCELAR`. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

- Cada operación de `ReparacionbienService` ejecuta su mutación y el asiento correspondiente en `Auditoria` dentro de `executeWithTraceability`. **[Implementado]**
- La sincronización automática con `Bien.estado` y `MovimientoBien` en la misma transacción permanece **[Propuesto]** hasta definir la regla de retorno de estado para bienes previamente `ASIGNADO`.
