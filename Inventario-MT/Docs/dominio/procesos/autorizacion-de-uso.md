# Proceso: Autorización de Uso

## 1. Objetivo del proceso
Habilitar o revocar el permiso operativo de un `Empleado` para utilizar un `Bien` determinado, de forma independiente de quién posea la responsabilidad patrimonial (`Asignacion`).

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `AutorizacionUso` | Registra la habilitación (`bienId`, `empleadoId`, `fechaDesde`, `fechaHasta`, `activa`, `motivoRevocacion`, `observaciones`). | **Definido** + **Implementado** |
| `Bien` | Verifica elegibilidad de uso mediante `puedeSerUtilizadoPor(empleadoId)`. | **Definido** + **Implementado** en modelo |
| `Empleado` | Sujeto autorizado a utilizar el bien. | **Implementado** |
| `Auditoria` | Registra otorgamiento, activación, desactivación o revocación de la autorización. | **Propuesto** / **Pendiente de orquestación** |

---

## 3. Secuencia lógica de intervención

1. Validar que el `Bien` y el `Empleado` existan y estén activos / no dados de baja. **[Propuesto]** *(Hoy solo se validan FKs en BD).*
2. Crear `AutorizacionUso` (`AutorizacionUsoService.create`) con `activa: true` y rango de vigencia (`fechaDesde`, `fechaHasta` opcional). **[Implementado]**
3. Consultar autorización efectiva mediante `Bien.puedeSerUtilizadoPor(empleadoId)` (retorna `true` si tiene `AutorizacionUso` vigente/activa o `Asignacion` vigente directa). **[Implementado]** en `Bien.model.js`.
4. Revocar o desactivar mediante `autorizacion.revocar(motivo, fecha)` o `AutorizacionUsoService.desactivar(id)`. **[Implementado]** en modelo / servicio *(nota: el método `revocar(motivo)` del modelo no está expuesto como endpoint específico en `AutorizacionUsoController`)*.

---

## 4. Validaciones y reglas de negocio aplicables

- **Coherencia de fechas**: `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)`. **[Implementado]**
- **Independencia respecto de `Asignacion`**: Un bien puede estar asignado a una `Oficina` o `Direccion` (o a un responsable) y tener múltiples empleados autorizados a utilizarlo vía `AutorizacionUso`. **[Definido]**
- **No genera `Remito` ni `MovimientoBien`**: Otorgar o revocar un permiso de uso no mueve ni transfiere patrimonialmente el bien. **[Propuesto]**
- **Unicidad de autorización activa por `(bienId, empleadoId)`**: Actualmente no hay índice único que impida crear múltiples registros activos simultáneos para el mismo par `(bienId, empleadoId)`. **[Pendiente]**
- **Impacto de `Bien` dado de baja o `EN_REPARACION`**: No está validado en `AutorizacionUsoService.create` si se puede autorizar uso sobre un bien en estado `BAJA`. **[Pendiente]**

---

## 5. Información que debería registrarse

- `AutorizacionUso`: `bienId`, `empleadoId`, `fechaDesde`, `fechaHasta`, `activa`, `motivoRevocacion`, `observaciones`.
- `Auditoria` (cuando se integre): `usuarioId`, `entidadTipo: "AutorizacionUso"`, acción y valores.

---

## 6. Operaciones dentro de una misma transacción

- Creación/actualización/revocación de `AutorizacionUso` + registro en `Auditoria`. **[Propuesto]**

> **Estado actual en código**: `AutorizacionUsoService` opera solo sobre `autorizaciones_uso` en transacciones individuales de DAO, sin `Auditoria` ni validación de `Bien.estado`.
