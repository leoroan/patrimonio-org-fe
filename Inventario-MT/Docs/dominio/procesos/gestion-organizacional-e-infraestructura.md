# Proceso: Gestión Organizacional e Infraestructura

## 1. Objetivo del proceso
Administrar la estructura institucional (`Empresa`, `Direccion`, `Empleado`, `AdscripcionEmpleado`, `ResponsabilidadOficina`) y la estructura física (`Edificio`, `Ubicacion`, `Oficina`, `Deposito`) sobre las cuales operan los bienes patrimoniales.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Empresa` | Raíz institucional para direcciones, edificios y categorías de bienes. | **Implementado** |
| `Direccion` | Jerarquía orgánica (`direccionPadreId`); agrupa oficinas y adscripciones. | **Implementado** |
| `Empleado` | Personal con jerarquía recursiva (`superiorId`). | **Implementado** |
| `AdscripcionEmpleado` | Historial de pertenencia de un empleado a `Direccion` y `Oficina` opcional (única vigente). | **Implementado** |
| `ResponsabilidadOficina` | Historial de empleados responsables de una `Oficina`. | **Implementado** |
| `Edificio` | Sede física perteneciente a una `Empresa`. | **Implementado** |
| `Ubicacion` | Punto físico unificado (`EDIFICIO`, `OFICINA`, `DEPOSITO`) dentro de un `Edificio`. | **Implementado** |
| `Oficina` | Especialización de `Ubicacion` (`tipo_ubicacion = 'OFICINA'`) vinculada a `Direccion`. | **Implementado** |
| `Deposito` | Especialización de `Ubicacion` (`tipo_ubicacion = 'DEPOSITO'`). | **Implementado** |

---

## 3. Secuencia lógica de intervención

### A. Alta de espacios físicos (`Oficina` / `Deposito`)
1. Crear `Edificio` asociado a `Empresa`. **[Implementado]**
2. Crear `Ubicacion` con `tipo = "OFICINA"` o `"DEPOSITO"` dentro del `Edificio`. **[Implementado]**
3. Crear `Oficina` (asociada a `Direccion`, `Edificio` y `Ubicacion`) o `Deposito` (asociado a `Edificio` y `Ubicacion`). **[Implementado]** *(Nota: actualmente requiere crear `Ubicacion` primero o pasar `ubicacionId`; no se crea `Ubicacion` automáticamente al crear `Oficina`/`Deposito`).*

### B. Adscripción y cambio de área de `Empleado`
1. Si el empleado tiene una `AdscripcionEmpleado` vigente (`fechaHasta === null`), debe finalizarse (`PUT /:id/finalizar`) antes de crear la nueva. **[Definido]** / **[Implementado]** *(el índice único en BD fuerza el bloqueo si no se finaliza primero, pero no hay servicio orquestado que haga el cierre + alta en un solo paso).*
2. Crear nueva `AdscripcionEmpleado` hacia `Direccion` (y `Oficina` opcional). **[Implementado]**

### C. Designación de responsable de `Oficina`
1. Crear `ResponsabilidadOficina` vinculando `Empleado` y `Oficina`. **[Implementado]**
2. Al cesar la responsabilidad, ejecutar `PUT /:id/finalizar`. **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Compatibilidad estricta `Ubicacion` ↔ `Oficina` / `Deposito`**: Garantizada por `CHECK`, FK compuesta `(ubicacion_id, edificio_id, tipo_ubicacion)` y hook `beforeSave` en `Oficina` y `Deposito`. **[Definido]** + **[Implementado]**
- **Unicidad de adscripción vigente**: Índice único funcional `uq_adscripciones_empleado_vigente` impide dos adscripciones abiertas para el mismo empleado. **[Definido]** + **[Implementado]**
- **Anti-ciclos jerárquicos**: `Direccion.jerarquiaValida()` y `Empleado.jerarquiaValida()` impiden autorreferencia directa (`id === padreId`). *(Nota: la prevención de ciclos multi-nivel solo existe en consulta `Empleado.esSuperiorDe()`, no en validación de escritura).* **[Implementado]** parcial.
- **Preservación referencial**: Todas las eliminaciones físicas/lógicas verifican dependencias en transacción `REPEATABLE_READ` con `LOCK.UPDATE`. **[Implementado]**
- **Creación acoplada `Ubicacion` + `Oficina`/`Deposito`**: No está definido si el alta de `Oficina`/`Deposito` debe crear su `Ubicacion` automáticamente en una transacción o seguir recibiendo `ubicacionId` preexistente. **[Pendiente]**

---

## 5. Información que debería registrarse

- Altas, modificaciones, activaciones/desactivaciones, finalizaciones de adscripción/responsabilidad y registro en `Auditoria` (actualmente no conectado en estos servicios). **[Propuesto]**

---

## 6. Operaciones dentro de una misma transacción

- Cambio de adscripción (finalizar anterior + crear nueva + `Auditoria`). **[Propuesto]**
- Creación conjunta de `Ubicacion` + `Oficina` o `Deposito` (si se adopta alta unificada). **[Propuesto]**
- Creación de entidades hijas desde padres (`EmpresaService`, `DireccionService`, `EdificioService`, `OficinaService`, `UbicacionService`, `EmpleadoService`): ya utilizan `sequelize.transaction` en `_crearRelacionado`, aunque sin registro en `Auditoria`. **[Implementado]** parcial.
