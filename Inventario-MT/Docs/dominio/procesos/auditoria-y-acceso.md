# Proceso: Auditoría Técnica y Acceso al Sistema

## 1. Objetivo del proceso
Controlar la autenticación, gestión de cuentas de `Usuario` vinculadas a `Empleado`, autorización RBAC (`Rol`, `Permiso`), sesiones (`Session`) y registro transversal e inmutable de eventos en `Auditoria` a través de todos los recursos del dominio.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Empleado` | Persona física asociada 1:1 a `Usuario` y operador de movimientos patrimoniales y de insumos (`resolveMovimientoEmpleadoId`). | **Implementado** |
| `Usuario` | Credenciales, estado de verificación/bloqueo, tokens de password y relación con roles. | **Implementado** |
| `Rol` / `Permiso` | Catálogo de perfiles y permisos de API por recurso, con formato `acción recurso` (por ejemplo, `ver empleado`). | **Implementado** |
| `UsuarioRol` / `RolPermiso` | Tablas puente N:N de asignación RBAC. | **Implementado** |
| `Session` | Persistencia de sesiones/tokens SSO con expiración. | **Implementado** |
| `Auditoria` | Bitácora técnica inmutable (`usuarioId`, `entidadTipo`, `entidadId`, `accion`, `valoresAnteriores`, `valoresNuevos`, IP, userAgent). | **Implementado** transversalmente mediante `executeWithTraceability` |

---

## 3. Secuencia lógica de intervención

### A. Alta y gestión de `Usuario` (`UsuarioService`)
1. En una transacción Sequelize, resolver o crear el `Empleado` asociado (verificando unicidad de `dni`, `legajo`, `email`). **[Implementado]**
2. Crear `Usuario` vinculado a `empleadoId`, validar roles gestionables (protegiendo rol admin) y asignar `UsuarioRol`. **[Implementado]**
3. Generar tokens de verificación de email y establecimiento inicial de contraseña. **[Implementado]**
4. Registrar el evento en `Auditoria` dentro de la misma transacción. **[Implementado]**
5. Enviar correo electrónico post-commit. **[Implementado]**

### B. Autenticación y autorización RBAC
1. `SessionController.login` autentica vía Passport, emite cookie/JWT y `SessionService` gestiona sesión. **[Implementado]**
2. `CustomRouter` + `authorizerMiddleware` validan JWT (`passport.authenticate("jwt")`) y comparan la política exacta de cada ruta con los permisos efectivos del usuario, usando el formato `acción recurso` (por ejemplo, `["ver empleado"]` o `["editar remito"]`). **[Implementado]**
3. Las operaciones de dominio que modifican un recurso existente (activar, restaurar, confirmar, ajustar stock, cerrar o anular) usan `editar <recurso>`; las consultas usan `ver <recurso>`, las altas `crear <recurso>` y las bajas `borrar <recurso>`. Las rutas públicas y las protegidas por clave de servicio conservan su política propia. **[Implementado]**

#### Permisos iniciales por rol

El seeder asigna estos permisos por defecto sobre todos los recursos con rutas RBAC, incluido `log`:

| Rol | Permisos por recurso |
| --- | --- |
| `ADMIN` | `ver`, `crear`, `editar` y `borrar` |
| `DIRECTOR` | `ver` |
| `ENCARGADO` | `ver` y `editar` |
| `EMPLEADO` | `ver` |

Cada permiso tiene una descripción específica de la acción y el recurso. Los antiguos permisos globales (`crear`, `leer`, `editar`, `borrar`, `borrar-empleado`) se conservan como registros heredados para no romper referencias, se marcan obsoletos y se quitan de las asignaciones de los cuatro roles iniciales. Al volver a ejecutar el seeder se restauran los permisos por defecto, pero se preservan asignaciones adicionales de permisos por recurso.

Las rutas de salud (`PUBLIC` y `SERVICE_KEY`) y las operaciones de autenticación/autoservicio de sesión (`login`, `register`, `logout`) no forman parte de esta matriz RBAC. `logout` sigue exigiendo JWT, pero no un permiso de rol: cada usuario solo cierra su propia sesión. Este control autoriza acciones por endpoint/recurso; no restringe por sí solo qué registros o campos puede consultar o modificar cada usuario.

### C. Auditoría transversal y prevención de doble bitácora
1. Todo controlador propaga `this.getOperationContext(req)` (`usuario`, `ip`, `userAgent`) hacia la capa de servicio. **[Implementado]**
2. `GenericService` y los servicios especializados ejecutan las mutaciones dentro de `executeWithTraceability`, insertando el registro de `Auditoria` en la **misma transacción** que la operación de negocio:
   - Acciones estándar CRUD: `CREATE`, `UPDATE`, `DELETE`, `RESTORE`. **[Implementado]**
   - Acciones específicas de dominio: `CAMBIO_ESTADO`, `BAJA` (`Bien`), `CONFIRMAR`, `ANULAR` (`Remito` y `RemitoInsumo`), `CERRAR`, `ANULAR` (`OrdenCompra`), `AJUSTE_POSITIVO`, `AJUSTE_NEGATIVO` (`StockInsumo`). **[Implementado]**
3. `NON_AUDITED_MODELS` en `GenericService` excluye explícitamente `"Auditoria"`, `"MovimientoBien"` y `"MovimientoInsumo"` para evitar recursividad infinita y no duplicar asientos sobre bitácoras históricas que ya son inmutables. **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Vínculo 1:1 `Empleado` ↔ `Usuario`**: Un `Empleado` puede existir sin `Usuario`, pero todo `Usuario` requiere un `empleadoId` único y válido. **[Definido]** + **[Implementado]**
- **Separación entre `Usuario` (auditoría) y `Empleado` (operación física)**: `Auditoria.usuarioId` registra la cuenta digital que ejecutó la petición HTTP, mientras que `MovimientoBien.empleadoId` y `MovimientoInsumo.empleadoId` registran el empleado responsable resuelto vía `resolveMovimientoEmpleadoId`. **[Definido]** + **[Implementado]**
- **Protección de rol administrador**: `UsuarioService` y `UsuarioRolService` bloquean la asignación o revocación del rol administrador protegido (`esRolProtegidoAdmin`). **[Implementado]**
- **Inmutabilidad de `Auditoria`, `MovimientoBien` y `MovimientoInsumo`**: Los tres modelos poseen hooks `beforeUpdate` y `beforeDestroy` que lanzan excepción, además de bloquear mutaciones en sus respectivos servicios. **[Definido]** + **[Implementado]**

---

## 5. Información que debería registrarse

- En `Auditoria`: `usuarioId`, `entidadTipo`, `entidadId`, `accion`, `valoresAnteriores` (JSON sanitizado mediante `toPlainSnapshot` sin credenciales), `valoresNuevos` (JSON), `direccionIp`, `userAgent`, `fecha`. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

- Todas las operaciones de escritura en `GenericService`, `UsuarioService`, `BienService`, `RemitoService`, `OrdencompraService`, `StockinsumoService`, `RemitoinsumoService`, `RemitoinsumodetalleService` y demás recursos ejecutan la escritura de negocio y la inserción en `Auditoria` dentro de una única transacción Sequelize (`executeWithTraceability`). **[Implementado]**
