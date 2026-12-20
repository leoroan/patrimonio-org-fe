# Arquitectura de Permisos, Roles Base y Sub-Roles Funcionales

Documentación técnica del sistema de autorización basado en permisos granulares desacoplados por recurso (`*.permissions.js`), carga dinámica (`permissionsLoader.js`), roles base, sub-roles funcionales componibles y sincronización idempotente vía seeder.

---

## 1. Resumen y Motivación

Anteriormente, el seeder de roles y permisos generaba el catálogo mediante un **producto cartesiano hardcodeado** (`RECURSOS × 4 acciones`: `ver`, `crear`, `editar`, `borrar`). Ese enfoque presentaba varias limitaciones críticas:

- **Acoplamiento centralizado**: cada recurso nuevo o acción específica requería editar manualmente el seeder y mantener strings sincronizados a mano en las rutas (`*.route.js`).
- **Falta de granularidad real**: no reflejaba endpoints específicos del dominio (como `ver usuario perfil`, `deshabilitar usuario`, `rehabilitar usuario`, `emitir remito`, `aprobar autorizacionuso`, etc.) y generaba permisos inexistentes para recursos de solo lectura (como `auditoria` o `log`).
- **Magic strings en rutas**: las rutas declaraban strings literales en `authorizerMiddleware`, propensos a typos silenciosos que solo fallaban en runtime.
- **Residuos en base de datos**: al renombrar o eliminar permisos, quedaban filas huérfanas en `permisos` y `roles_permisos`.
- **Roles monolíticos**: solo existían 4 roles jerárquicos (`ADMIN`, `DIRECTOR`, `ENCARGADO`, `EMPLEADO`), sin capacidad de otorgar responsabilidades acotadas por dominio (por ejemplo, gestionar insumos o auditar logs sin dar acceso total de `ENCARGADO`).

### Solución implementada

Se migró a una **arquitectura desacoplada por recurso**:

1. Cada recurso declara sus propios permisos en `src/resources/<recurso>/<recurso>.permissions.js`.
2. `src/resources/_shared/permissionsLoader.js` descubre, importa y valida dinámicamente todos los catálogos sin efectos secundarios de Express ni de Sequelize.
3. Cada `*.route.js` importa las constantes desde su `*.permissions.js` en lugar de usar magic strings.
4. El seeder `src/db/seeders/20261127000002-roles-permisos-api.js` consume `loadResourcePermissions()`, sincroniza de forma idempotente `permisos`, `roles` y `roles_permisos`, y elimina permisos obsoletos sin dejar residuos.
5. Se incorporaron **6 sub-roles funcionales componibles** sobre los 4 roles base (10 roles en total), aprovechando la relación N:N `usuarios_roles` para componer múltiples roles por usuario.

---

## 2. Arquitectura y Flujo Completo

### 2.1 Contrato de `src/resources/<recurso>/<recurso>.permissions.js`

Cada recurso protegido posee su propio archivo de permisos junto a su router y controlador. Ejemplo real (`src/resources/usuario/usuario.permissions.js`):

```js
export const RESOURCE_CODE = "usuario";

export const USUARIO_PERMISSIONS = {
  VER_LISTA: {
    accion: "ver usuario",
    descripcion: "Permite consultar el listado de usuarios.",
    puedeVer: true,
    roles: ["ADMIN", "DIRECTOR", "ENCARGADO"],
  },
  VER_PERFIL: {
    accion: "ver usuario perfil",
    descripcion: "Permite consultar el perfil del usuario autenticado.",
    puedeVer: true,
    roles: ["ADMIN", "DIRECTOR", "ENCARGADO", "EMPLEADO"],
  },
  CREAR: {
    accion: "crear usuario",
    descripcion: "Permite crear nuevos usuarios.",
    puedeVer: false,
    roles: ["ADMIN", "ENCARGADO"],
  },
  // ...
};

export default {
  resourceCode: RESOURCE_CODE,
  permissions: Object.values(USUARIO_PERMISSIONS),
};
```

**Reglas del contrato:**

- **`RESOURCE_CODE`**: string único en minúsculas que identifica el dominio del recurso (ej. `"usuario"`, `"bien"`, `"stockinsumo"`). Es utilizado por los predicados de dominio de los sub-roles en el seeder.
- **`<RECURSO>_PERMISSIONS`**: objeto con constantes nombradas en `UPPER_SNAKE_CASE`, consumido directamente por `<recurso>.route.js`.
- **`default` export**: objeto `{ resourceCode: RESOURCE_CODE, permissions: Object.values(<RECURSO>_PERMISSIONS) }`, consumido por `permissionsLoader.js`.
- **Propiedades de cada permiso**:
  - `accion` (`string`, obligatorio, único globalmente): identificador exacto que se persiste en `permisos.accion` y se valida en `authorizerMiddleware`. **Límite de columna en DB: `<= 75` caracteres.**
  - `descripcion` (`string`): explicación legible del alcance del permiso. **Límite de columna en DB: `<= 150` caracteres.**
  - `puedeVer` (`boolean`): indica si el permiso es de solo lectura/consulta (`true`) o implica mutación/escritura (`false`). Es usado tanto para metadatos/UI como por reglas de sub-roles de solo lectura (ej. `AUDITOR` filtra `perm.puedeVer === true`).
  - `roles` (`string[]`): lista de roles base que reciben explícitamente este permiso (ej. `["ADMIN", "DIRECTOR", "ENCARGADO"]`).

### 2.2 Carga dinámica con `permissionsLoader.js`

`src/resources/_shared/permissionsLoader.js` exporta `loadResourcePermissions()` (como named y default export):

1. Escanea `src/resources/` de forma ordenada, ignorando directorios que comienzan con `_` (como `_shared`).
2. Dentro de cada directorio de recurso, busca archivos terminados en `.permissions.js` y los importa dinámicamente vía `pathToFileURL`.
3. **Validaciones estrictas en tiempo de carga**:
   - Verifica que `resourceCode` exista y sea un string no vacío.
   - Verifica que cada permiso tenga una `accion` string no vacía.
   - Verifica **unicidad global** de `accion` usando un `Map` (`seenAcciones`): si dos archivos definen la misma `accion`, lanza un error detallando ambos paths.
4. **Retorno**:
   ```js
   {
     permissions: Array<{
       accion: string,
       descripcion: string,
       puedeVer: boolean,
       roles: string[],
       resourceCode: string, // adjuntado automáticamente desde RESOURCE_CODE
     }>,
     coveredResources: Set<string>
   }
   ```
5. **Sin efectos secundarios**: solo usa `node:fs/promises`, `node:path` y `node:url`. No instancia Express, routers, servicios ni conexiones a Sequelize, lo que permite ejecutarlo de forma segura desde seeders, scripts CLI y tests unitarios.

### 2.3 Consumo en `*.route.js` y validación en `authorizer.middleware.js`

#### Consumo en rutas (`*.route.js`)

Los routers heredan de `CustomRouter` y pasan `policies` como segundo argumento al registrar cada endpoint, usando las constantes importadas desde `*.permissions.js` (eliminando magic strings):

```js
import { USUARIO_PERMISSIONS } from "./usuario.permissions.js";

this.get("/", [USUARIO_PERMISSIONS.VER_LISTA.accion], passport.authenticate("jwt"), globalRateLimiter, (req, res) => {
  return this.controller.findAll(req, res);
});
```

#### Flujo de validación en `src/middlewares/authorizer.middleware.js`

`authorizerMiddleware(policies = [])` evalúa cada request en el siguiente orden:

1. **Bypass público**: si `policies` está vacío (`[]`), no es un array o incluye `"PUBLIC"`, permite continuar inmediatamente (`next()`).
2. **Bypass de servicios internos**: si `policies` incluye una clave definida en `serviceKeyPolicies`:
   - `"MICRO-SERVICE-KEY"`: valida el header `x-micro-service-key` contra `process.env.KEY_MSERV_MAIL`.
   - `"SERVICE_KEY"`: valida el header `x-service-key` contra `process.env.HEALTH_SERVICE_KEY`.
   Si falta o no coincide, responde `401 Unauthorized`.
3. **Autenticación y estado del usuario**:
   - Toma `req.user?.id ?? req.user?.sub`. Si no existe → `401 Unauthorized`.
   - Consulta `models.Usuario.scope("loginSoloScope").findByPk(userId)` (que incluye `roles` y sus `permisos`). Si no existe → `401 Unauthorized`.
   - Si `user.bloqueado` o `!user.activo` → `403 Forbidden`.
4. **Unión de permisos de múltiples roles**:
   - Ordena `user.roles` por `nivel` ascendente (`(a.nivel ?? 99) - (b.nivel ?? 99)`).
   - Aplana todos los `permisos.accion` de todos los roles activos del usuario (`rawRolePermissions`).
   - Filtra y deduplica mediante `resolveUserPermissions()` contra los permisos existentes en la tabla `permisos` (`effectivePermissions`).
5. **Match exacto con semántica OR**:
   - Evalúa `policies.some((policy) => hasPermission(effectivePermissions, policy))` donde `hasPermission` verifica `userPermissions.includes(requiredPermission)`.
   - Basta con que el usuario posea **al menos uno** de los permisos listados en `policies` para ser autorizado; de lo contrario → `403 Forbidden`.
6. **Enriquecimiento de `req.user`**:
   - Adjunta `rol` (el rol de menor `nivel`, es decir mayor jerarquía), `roles` (array con todos los nombres de roles del usuario) y `permissions` (array deduplicado de permisos efectivos).

### 2.4 Recursos públicos sin catálogo de permisos

Existen dos recursos en `src/resources/` que **no** tienen archivo `*.permissions.js` porque operan fuera del esquema RBAC de usuario autenticado:

- **`health`**: endpoints de monitoreo/liveness protegidos por `"PUBLIC"` o `"SERVICE_KEY"`.
- **`session`**: endpoints de autenticación (login, logout, refresh, recuperación de contraseña) accesibles sin sesión previa (`[]` / `"PUBLIC"`).

---

## 3. Roles Base y Sub-Roles Funcionales Componibles (10 roles)

El sistema define **4 roles base** (niveles `0` a `3`) asignados explícitamente en el array `roles` de cada permiso, y **6 sub-roles funcionales** (niveles `4` a `9`) calculados dinámicamente en el seeder mediante predicados sobre `resourceCode`, `puedeVer` y `accion`.

### 3.1 Helpers de dominio en el seeder

- `isReadOnlyForResources(resources)`: selecciona permisos cuyo `resourceCode` pertenezca al conjunto y cumplan `perm.puedeVer === true`.
- `isNonDeleteForResources(resources)`: selecciona permisos cuyo `resourceCode` pertenezca al conjunto y cuya `accion` **no** comience con `"borrar "` (`!perm.accion.startsWith("borrar ")`).

### 3.2 Tabla completa de roles

| Nombre | Nivel | Descripción | Regla de asignación | Recursos cubiertos | Permisos |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `ADMIN` | 0 | Administrador general del sistema | Explícita (`perm.roles`) | Todos los recursos (36) | **244** |
| `DIRECTOR` | 1 | Dirección con acceso de consulta patrimonial | Explícita (`perm.roles`) | Consulta transversal + aprobaciones/vistas directivas | **78** |
| `ENCARGADO` | 2 | Encargado operativo de inventario | Explícita (`perm.roles`) | Operación general de inventario sin borrados críticos | **192** |
| `EMPLEADO` | 3 | Empleado con acceso básico de consulta | Explícita (`perm.roles`) | Consulta básica y perfil propio | **62** |
| `AUDITOR` | 4 | Auditor con acceso de solo lectura a trazabilidad y logs | Dominio (`isReadOnlyForResources`) | `auditoria`, `log`, `movimientobien`, `movimientoinsumo` | **9** |
| `GESTOR_PATRIMONIO` | 5 | Gestor operativo de bienes patrimoniales, asignaciones y reparaciones | Dominio (`isNonDeleteForResources`) | `bien`, `componentebien`, `lineamovilbien`, `asignacion`, `autorizacionuso`, `movimientobien`, `reparacionbien`, `categoriabien`, `marca`, `modelo` | **59** |
| `GESTOR_INSUMOS` | 6 | Gestor operativo de insumos, stock y depósitos | Dominio (`isNonDeleteForResources`) | `insumo`, `stockinsumo`, `movimientoinsumo`, `compatibilidadmodeloinsumo`, `deposito`, `remitoinsumo`, `remitoinsumodetalle` | **33** |
| `GESTOR_COMPRAS` | 7 | Gestor de proveedores, órdenes de compra y remitos | Dominio (`isNonDeleteForResources`) | `proveedor`, `ordencompra`, `remito`, `remitodetalle`, `remitoinsumo`, `remitoinsumodetalle` | **34** |
| `GESTOR_ESTRUCTURA` | 8 | Gestor de estructura organizacional, ubicaciones y empleados | Dominio (`isNonDeleteForResources`) | `empresa`, `direccion`, `edificio`, `ubicacion`, `oficina`, `responsabilidadoficina`, `empleado`, `adscripcionempleado` | **67** |
| `GESTOR_SEGURIDAD` | 9 | Gestor de usuarios, roles y permisos del sistema | Dominio (`isNonDeleteForResources`) | `usuario`, `rol`, `permiso`, `rolpermiso`, `usuariorol` | **25** |

> **Nota**: Ningún sub-rol funcional (`GESTOR_*`) incluye permisos destructivos (`borrar *`), reservando la eliminación definitiva para `ADMIN` (o reglas explícitas excepcionales).

### 3.3 Composición de roles múltiples por usuario

Gracias a la tabla intermedia `usuarios_roles` (relación N:N) y a la lógica de unión en `authorizerMiddleware`, un usuario puede tener **un rol base + uno o más sub-roles funcionales** simultáneamente:

- **`EMPLEADO` + `GESTOR_INSUMOS`**: mantiene la consulta básica de un empleado (`62` permisos) y suma la operación completa de insumos, stock y depósitos sin borrado (`33` permisos). Sus permisos efectivos son la unión deduplicada de ambos conjuntos.
- **`DIRECTOR` + `AUDITOR`**: combina la vista directiva (`78` permisos) con acceso de solo lectura a `auditoria`, `log`, `movimientobien` y `movimientoinsumo` (`9` permisos).
- **`EMPLEADO` + `GESTOR_COMPRAS` + `GESTOR_PATRIMONIO`**: habilita el circuito completo de compra y alta/asignación de bienes sin otorgar acceso a seguridad (`usuario`/`rol`) ni estructura organizacional.

El campo `req.user.rol` refleja siempre el rol de **menor `nivel`** (el rol base principal), mientras que `req.user.roles` expone todos los roles asignados y `req.user.permissions` contiene la unión efectiva de permisos.

---

## 4. Funcionamiento del Seeder (`20261127000002-roles-permisos-api.js`)

El seeder `src/db/seeders/20261127000002-roles-permisos-api.js` es la **fuente de verdad** para la sincronización de `permisos`, `roles` y `roles_permisos` en la base de datos. Todo el proceso corre dentro de una **única transacción Sequelize** (`commit` al finalizar, `rollback` ante cualquier error).

### 4.1 Flujo transaccional paso a paso

1. **Carga dinámica**: invoca `loadResourcePermissions()` y construye:
   - `PERMISOS`: lista de `{ accion, descripcion, puedeVer }`.
   - `ROLES`: para cada rol de `ROLES_BASE`, calcula su conjunto deduplicado de acciones combinando `perm.roles.includes(rol.nombre)` y `matchPermission(perm)`.
2. **Paso 1 — Empresa inicial**: hace upsert en `empresas` usando `process.env.EMPRESA_NOMBRE` (o `"Empresa a definir"`).
3. **Paso 2 — Upsert en `permisos`**: recorre `PERMISOS`; si la `accion` ya existe actualiza `descripcion`, `puedeVer` y `updatedAt`; si no existe, inserta el registro. Guarda el mapa `permisoIds[accion] = id`.
4. **Paso 2b — Limpieza de permisos obsoletos (cero residuos)**:
   - Busca en `permisos` todos los registros cuya `accion` ya no esté en `activeAcciones` (`NOT IN (:activeAcciones)`).
   - Si existen, elimina primero sus vínculos en `roles_permisos` (`DELETE FROM roles_permisos WHERE permiso_id IN (:obsoleteIds)`) y luego los registros en `permisos`.
5. **Paso 3 — Upsert en `roles` y sincronización exacta de `roles_permisos`**:
   - Para cada rol, hace upsert en `roles` (actualizando `descripcion`, `nivel`, `activo: true`, `deletedAt: null`).
   - Calcula `expectedPermisoIds` para ese rol.
   - **Elimina sobrantes**: `DELETE FROM roles_permisos WHERE rol_id = :rolId AND permiso_id NOT IN (:expectedPermisoIds)` (o todos los del rol si el conjunto está vacío).
   - **Inserta faltantes**: para cada `permisoId` esperado que no exista en `roles_permisos`, inserta el vínculo.
6. **Paso 4 — Empleados y usuarios iniciales**: asegura el usuario `ADMIN` (vía variables `ADMIN_USER`, `ADMIN_EMAIL`, `ADMIN_PASS`) y los 3 usuarios mock (`director.inv`, `encargado.inv`, `empleado.inv`) con sus vínculos en `usuarios_roles`.
7. **Método `down`**: es intencionalmente no destructivo (no borra datos) porque el seeder actúa como sincronizador idempotente.

### 4.2 Comandos de ejecución y solución a `Migration is not pending`

#### Ejecutar el seeder por primera vez
```bash
npx sequelize-cli db:seed --seed 20261127000002-roles-permisos-api.js --env development
```

#### Re-ejecutar el seeder tras modificar permisos o roles
Si el seeder ya figura como ejecutado en la tabla `SequelizeData` (cuando se usa storage de seeders), Sequelize CLI devolverá el error:
```text
ERROR: Migration is not pending: 20261127000002-roles-permisos-api.js
```
Esto ocurre porque `sequelize-cli` registra los seeders aplicados y bloquea su re-ejecución directa. Como `down()` no elimina datos, basta con desmarcarlo con `db:seed:undo` y volver a ejecutarlo:

```bash
npx sequelize-cli db:seed:undo --seed 20261127000002-roles-permisos-api.js --env development
npx sequelize-cli db:seed --seed 20261127000002-roles-permisos-api.js --env development
```

#### Reset completo en entorno de desarrollo
Para deshacer todos los seeders y migraciones, recrear el esquema y volver a sembrar desde cero:
```bash
npm run db:reset
```
*(Ejecuta `db:seed:undo:all`, `db:migrate:undo:all`, `db:migrate` y `db:seed:all` en `--env development`.)*

---

## 5. Guía Paso a Paso para Agregar Permisos o Recursos Nuevos

### 5.1 Agregar un permiso a un recurso existente

Supongamos que se agrega un endpoint `PUT /api/usuario/exportar` en el recurso `usuario`:

1. **Definir la constante en `src/resources/usuario/usuario.permissions.js`**:
   ```js
   EXPORTAR: {
     accion: "exportar usuario", // <= 75 chars, único globalmente
     descripcion: "Permite exportar el listado de usuarios.", // <= 150 chars
     puedeVer: true, // true si es solo lectura; false si muta estado
     roles: ["ADMIN", "DIRECTOR"],
   },
   ```
   *(Como `default` exporta `Object.values(USUARIO_PERMISSIONS)`, el loader lo recogerá automáticamente.)*

2. **Consumir la constante en `src/resources/usuario/usuario.route.js`**:
   ```js
   this.get(
     "/exportar",
     [USUARIO_PERMISSIONS.EXPORTAR.accion],
     passport.authenticate("jwt"),
     globalRateLimiter,
     (req, res) => this.controller.exportar(req, res)
   );
   ```

3. **Re-ejecutar el seeder** para persistir el nuevo permiso y asignarlo a los roles correspondientes (`ADMIN`, `DIRECTOR` y, si aplica, `GESTOR_SEGURIDAD` por ser `resourceCode: "usuario"` y no empezar con `"borrar "`).

### 5.2 Crear un recurso nuevo desde cero y conectarlo a un sub-rol

1. **Crear `src/resources/<nuevo>/nuevo.permissions.js`**:
   ```js
   export const RESOURCE_CODE = "nuevo";

   export const NUEVO_PERMISSIONS = {
     VER_LISTA: {
       accion: "ver nuevo",
       descripcion: "Permite consultar el listado de nuevos.",
       puedeVer: true,
       roles: ["ADMIN", "DIRECTOR", "ENCARGADO", "EMPLEADO"],
     },
     CREAR: {
       accion: "crear nuevo",
       descripcion: "Permite crear nuevos registros.",
       puedeVer: false,
       roles: ["ADMIN", "ENCARGADO"],
     },
     BORRAR: {
       accion: "borrar nuevo",
       descripcion: "Permite eliminar registros.",
       puedeVer: false,
       roles: ["ADMIN"],
     },
   };

   export default {
     resourceCode: RESOURCE_CODE,
     permissions: Object.values(NUEVO_PERMISSIONS),
   };
   ```
2. **Usar `NUEVO_PERMISSIONS` en `src/resources/<nuevo>/nuevo.route.js`** en cada endpoint.
3. **Conectar a un sub-rol funcional (opcional)**: si el recurso pertenece a un dominio existente (ej. `GESTOR_PATRIMONIO`, `GESTOR_INSUMOS`, `GESTOR_COMPRAS`, `GESTOR_ESTRUCTURA`, `GESTOR_SEGURIDAD` o `AUDITOR`), agregar `"nuevo"` al array de recursos de ese sub-rol en `ROLES_BASE` dentro de `src/db/seeders/20261127000002-roles-permisos-api.js`.
4. **Re-ejecutar el seeder** para sincronizar la base de datos.

### 5.3 Checklist de verificación

Antes de hacer commit o abrir PR tras tocar permisos:

- [ ] **Sintaxis JS válida**:
  ```bash
  node --check src/resources/<recurso>/<recurso>.permissions.js
  node --check src/resources/<recurso>/<recurso>.route.js
  ```
- [ ] **Validación con `permissionsLoader.js`** (verifica unicidad de `accion`, `resourceCode` y límites de longitud):
  ```bash
  node --input-type=module -e "import { loadResourcePermissions } from './src/resources/_shared/permissionsLoader.js'; const { permissions, coveredResources } = await loadResourcePermissions(); const invalid = permissions.filter(p => p.accion.length > 75 || p.descripcion.length > 150); console.log({ resources: coveredResources.size, permissions: permissions.length, invalid }); if (invalid.length) process.exit(1);"
  ```
- [ ] **Re-ejecución del seeder** (`db:seed:undo` + `db:seed`) sin errores en desarrollo/test.
- [ ] **Sin magic strings** en `*.route.js` (todas las políticas referencian `*_PERMISSIONS.*.accion`, `"PUBLIC"`, `"SERVICE_KEY"` o `"MICRO-SERVICE-KEY"`).

---

## 6. Catálogo Completo de Permisos por Recurso (36 recursos, 244 permisos)

Listado generado directamente desde `loadResourcePermissions()`.

### adscripcionempleado (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver adscripcionempleado | true | Permite consultar el listado de adscripciones de empleados. |
| ver adscripcionempleado detalle | true | Permite consultar el detalle de una adscripción de empleado. |
| crear adscripcionempleado | false | Permite crear nuevas adscripciones de empleados. |
| incorporar adscripcionempleado | false | Permite incorporar un empleado mediante una adscripción. |
| editar adscripcionempleado | false | Permite modificar adscripciones de empleados. |
| finalizar adscripcionempleado | false | Permite finalizar la vigencia de una adscripción de empleado. |
| borrar adscripcionempleado | false | Permite eliminar adscripciones de empleados. |

### asignacion (6 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver asignacion | true | Permite consultar el listado de asignaciones de bienes. |
| ver asignacion detalle | true | Permite consultar el detalle y dependencias de una asignación. |
| crear asignacion | false | Permite crear nuevas asignaciones de bienes. |
| editar asignacion | false | Permite modificar asignaciones de bienes. |
| finalizar asignacion | false | Permite finalizar la vigencia de una asignación de bien. |
| borrar asignacion | false | Permite eliminar asignaciones de bienes. |

### auditoria (2 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver auditoria | true | Permite consultar el listado de registros de auditoría. |
| ver auditoria detalle | true | Permite consultar el detalle de un registro de auditoría. |

### autorizacionuso (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver autorizacionuso | true | Permite consultar el listado de autorizaciones de uso. |
| ver autorizacionuso detalle | true | Permite consultar el detalle y estructura de una autorización de uso. |
| crear autorizacionuso | false | Permite crear nuevas autorizaciones de uso. |
| editar autorizacionuso | false | Permite modificar autorizaciones de uso. |
| activar autorizacionuso | false | Permite activar autorizaciones de uso. |
| desactivar autorizacionuso | false | Permite desactivar autorizaciones de uso. |
| borrar autorizacionuso | false | Permite eliminar autorizaciones de uso. |

### bien (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver bien | true | Permite consultar el listado de bienes patrimoniales. |
| ver bien detalle | true | Permite consultar el detalle, estructura, dependencias e insumos compatibles de un bien. |
| crear bien | false | Permite crear nuevos bienes patrimoniales. |
| editar bien | false | Permite modificar datos de bienes patrimoniales. |
| cambiar estado bien | false | Permite cambiar el estado operativo de un bien patrimonial. |
| dar de baja bien | false | Permite dar de baja un bien patrimonial. |
| restaurar bien | false | Permite restaurar bienes patrimoniales eliminados. |
| borrar bien | false | Permite eliminar bienes patrimoniales. |

### categoriabien (10 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver categoriabien | true | Permite consultar el listado de categorías de bienes. |
| ver categoriabien detalle | true | Permite consultar el detalle, estructura y dependencias de una categoría de bien. |
| crear categoriabien | false | Permite crear nuevas categorías de bienes. |
| crear subcategoria categoriabien | false | Permite crear subcategorías dentro de una categoría de bien. |
| crear bien categoriabien | false | Permite crear bienes asociados a una categoría. |
| editar categoriabien | false | Permite modificar categorías de bienes. |
| activar categoriabien | false | Permite activar categorías de bienes. |
| desactivar categoriabien | false | Permite desactivar categorías de bienes. |
| restaurar categoriabien | false | Permite restaurar categorías de bienes eliminadas. |
| borrar categoriabien | false | Permite eliminar categorías de bienes. |

### compatibilidadmodeloinsumo (5 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver compatibilidadmodeloinsumo | true | Permite consultar el listado de compatibilidades entre modelos e insumos. |
| ver compatibilidadmodeloinsumo detalle | true | Permite consultar el detalle de una compatibilidad modelo-insumo. |
| crear compatibilidadmodeloinsumo | false | Permite crear nuevas compatibilidades entre modelos e insumos. |
| editar compatibilidadmodeloinsumo | false | Permite modificar compatibilidades entre modelos e insumos. |
| borrar compatibilidadmodeloinsumo | false | Permite eliminar compatibilidades entre modelos e insumos. |

### componentebien (6 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver componentebien | true | Permite consultar el listado de componentes de bienes. |
| ver componentebien detalle | true | Permite consultar el detalle de un componente de bien. |
| crear componentebien | false | Permite instalar o asociar nuevos componentes a un bien. |
| editar componentebien | false | Permite modificar componentes de bienes. |
| desinstalar componentebien | false | Permite desinstalar un componente de un bien. |
| borrar componentebien | false | Permite eliminar registros de componentes de bienes. |

### deposito (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver deposito | true | Permite consultar el listado de depósitos. |
| ver deposito detalle | true | Permite consultar el detalle y dependencias de un depósito. |
| crear deposito | false | Permite crear nuevos depósitos. |
| editar deposito | false | Permite modificar datos de depósitos. |
| activar deposito | false | Permite activar depósitos. |
| desactivar deposito | false | Permite desactivar depósitos. |
| restaurar deposito | false | Permite restaurar depósitos eliminados. |
| borrar deposito | false | Permite eliminar depósitos. |

### direccion (13 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver direccion | true | Permite consultar el listado de direcciones. |
| ver direccion detalle | true | Permite consultar el detalle, estructura, dependencias y resumen de traspaso de una dirección. |
| crear direccion | false | Permite crear nuevas direcciones. |
| crear subdireccion direccion | false | Permite crear subdirecciones dependientes de una dirección. |
| crear oficina direccion | false | Permite crear oficinas dependientes de una dirección. |
| crear adscripcion direccion | false | Permite crear adscripciones de empleados en una dirección. |
| crear asignacion direccion | false | Permite crear asignaciones de bienes en una dirección. |
| traspasar director direccion | false | Permite ejecutar el traspaso de director de una dirección. |
| editar direccion | false | Permite modificar datos de direcciones. |
| activar direccion | false | Permite activar direcciones. |
| desactivar direccion | false | Permite desactivar direcciones. |
| restaurar direccion | false | Permite restaurar direcciones eliminadas. |
| borrar direccion | false | Permite eliminar direcciones. |

### edificio (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver edificio | true | Permite consultar el listado de edificios. |
| ver edificio detalle | true | Permite consultar el detalle, estructura y dependencias de un edificio. |
| crear edificio | false | Permite crear nuevos edificios. |
| crear estructura edificio | false | Permite crear ubicaciones, oficinas y depósitos en un edificio. |
| editar edificio | false | Permite modificar datos de edificios. |
| cambiar estado edificio | false | Permite activar o desactivar edificios. |
| restaurar edificio | false | Permite restaurar edificios eliminados. |
| borrar edificio | false | Permite eliminar edificios. |

### empleado (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver empleado | true | Permite consultar el listado de empleados. |
| ver empleado detalle | true | Permite consultar el detalle, estructura y dependencias de un empleado. |
| crear empleado | false | Permite crear nuevos empleados. |
| gestionar relaciones empleado | false | Permite crear subordinados, adscripciones, responsabilidades y asignaciones de un empleado. |
| editar empleado | false | Permite modificar datos de empleados. |
| cambiar estado empleado | false | Permite activar o desactivar empleados. |
| restaurar empleado | false | Permite restaurar empleados eliminados. |
| borrar empleado | false | Permite eliminar empleados. |

### empresa (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver empresa | true | Permite consultar el listado de empresas. |
| ver empresa detalle | true | Permite consultar el detalle, estructura y dependencias de una empresa. |
| crear empresa | false | Permite crear nuevas empresas. |
| crear estructura empresa | false | Permite crear direcciones, edificios y categorías de bien en una empresa. |
| editar empresa | false | Permite modificar datos de empresas. |
| cambiar estado empresa | false | Permite activar o desactivar empresas. |
| restaurar empresa | false | Permite restaurar empresas eliminadas. |
| borrar empresa | false | Permite eliminar empresas. |

### insumo (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver insumo | true | Permite consultar el listado de insumos. |
| ver insumo detalle | true | Permite consultar el detalle, código, estructura y dependencias de un insumo. |
| ver stock insumo | true | Permite consultar el stock de un insumo por ubicación. |
| crear insumo | false | Permite crear nuevos insumos. |
| editar insumo | false | Permite modificar datos de insumos. |
| cambiar estado insumo | false | Permite activar, desactivar o alternar el estado de insumos. |
| restaurar insumo | false | Permite restaurar insumos eliminados. |
| borrar insumo | false | Permite eliminar insumos. |

### lineamovilbien (6 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver lineamovilbien | true | Permite consultar el listado de líneas móviles de bienes. |
| ver lineamovilbien detalle | true | Permite consultar el detalle de una línea móvil de bien por ID. |
| crear lineamovilbien | false | Permite crear nuevas líneas móviles de bienes. |
| editar lineamovilbien | false | Permite modificar datos de líneas móviles de bienes. |
| cambiar estado lineamovilbien | false | Permite activar o desactivar líneas móviles de bienes. |
| borrar lineamovilbien | false | Permite eliminar líneas móviles de bienes. |

### log (3 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver log | true | Permite consultar el listado de archivos de log. |
| ver archivo log | true | Permite visualizar el contenido de un archivo de log. |
| descargar log | true | Permite descargar archivos de log. |

### marca (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver marca | true | Permite consultar el listado de marcas. |
| ver marca detalle | true | Permite consultar el detalle, estructura y dependencias de una marca. |
| crear marca | false | Permite crear nuevas marcas. |
| crear modelo marca | false | Permite crear modelos asociados a una marca. |
| editar marca | false | Permite modificar datos de marcas. |
| cambiar estado marca | false | Permite activar, desactivar o alternar el estado de marcas. |
| restaurar marca | false | Permite restaurar marcas eliminadas. |
| borrar marca | false | Permite eliminar marcas. |

### modelo (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver modelo | true | Permite consultar el listado de modelos. |
| ver modelo detalle | true | Permite consultar el detalle, insumos compatibles, estructura y dependencias de un modelo. |
| crear modelo | false | Permite crear nuevos modelos. |
| editar modelo | false | Permite modificar datos de modelos. |
| cambiar estado modelo | false | Permite activar, desactivar o alternar el estado de modelos. |
| restaurar modelo | false | Permite restaurar modelos eliminados. |
| borrar modelo | false | Permite eliminar modelos. |

### movimientobien (2 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver movimientobien | true | Permite consultar el historial y listado de movimientos de bienes. |
| ver movimientobien detalle | true | Permite consultar el detalle de un movimiento de bien. |

### movimientoinsumo (2 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver movimientoinsumo | true | Permite consultar el listado de movimientos de insumos. |
| ver movimientoinsumo detalle | true | Permite consultar el detalle de un movimiento de insumo por ID. |

### oficina (12 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver oficina | true | Permite consultar el listado de oficinas. |
| ver oficina detalle | true | Permite consultar el detalle, estructura y dependencias de una oficina. |
| crear oficina | false | Permite crear nuevas oficinas. |
| gestionar oficina adscripcion | false | Permite registrar adscripciones de empleados en una oficina. |
| gestionar oficina responsabilidad | false | Permite registrar responsabilidades en una oficina. |
| gestionar oficina asignacion | false | Permite registrar asignaciones de bienes en una oficina. |
| traspasar oficina responsable | false | Permite traspasar el responsable de una oficina. |
| activar oficina | false | Permite activar oficinas desactivadas. |
| desactivar oficina | false | Permite desactivar oficinas. |
| restaurar oficina | false | Permite restaurar oficinas eliminadas. |
| editar oficina | false | Permite modificar datos de oficinas. |
| borrar oficina | false | Permite eliminar oficinas. |

### ordencompra (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver ordencompra | true | Permite consultar el listado de órdenes de compra. |
| ver ordencompra detalle | true | Permite consultar el detalle, estructura y dependencias de una orden de compra. |
| crear ordencompra | false | Permite crear nuevas órdenes de compra. |
| cerrar ordencompra | false | Permite cerrar órdenes de compra. |
| anular ordencompra | false | Permite anular órdenes de compra. |
| editar ordencompra | false | Permite modificar datos de órdenes de compra. |
| borrar ordencompra | false | Permite eliminar órdenes de compra. |

### permiso (5 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver permiso | true | Permite consultar el listado de permisos del sistema. |
| ver permiso detalle | true | Permite consultar el detalle y dependencias de un permiso por ID. |
| crear permiso | false | Permite crear nuevos permisos en el sistema. |
| editar permiso | false | Permite modificar permisos del sistema. |
| borrar permiso | false | Permite eliminar permisos del sistema. |

### proveedor (9 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver proveedor | true | Permite consultar el listado de proveedores. |
| ver proveedor detalle | true | Permite consultar el detalle, estructura y dependencias de un proveedor. |
| crear proveedor | false | Permite crear nuevos proveedores. |
| activar proveedor | false | Permite activar proveedores desactivados. |
| desactivar proveedor | false | Permite desactivar proveedores. |
| alternar estado proveedor | false | Permite alternar el estado activo o inactivo de un proveedor. |
| restaurar proveedor | false | Permite restaurar proveedores eliminados. |
| editar proveedor | false | Permite modificar datos de proveedores. |
| borrar proveedor | false | Permite eliminar proveedores. |

### remito (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver remito | true | Permite consultar el listado de remitos. |
| ver remito detalle | true | Permite consultar el detalle y dependencias de un remito por ID. |
| crear remito | false | Permite crear nuevos remitos. |
| confirmar remito | false | Permite confirmar remitos. |
| anular remito | false | Permite anular remitos. |
| editar remito | false | Permite modificar datos de remitos. |
| borrar remito | false | Permite eliminar remitos. |

### remitodetalle (5 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver remitodetalle | true | Permite consultar el listado de detalles de remitos. |
| ver remitodetalle detalle | true | Permite consultar el detalle y dependencias de un ítem de remito por ID. |
| crear remitodetalle | false | Permite crear nuevos detalles de remitos. |
| editar remitodetalle | false | Permite modificar detalles de remitos. |
| borrar remitodetalle | false | Permite eliminar detalles de remitos. |

### remitoinsumo (7 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver remitoinsumo | true | Permite consultar el listado de remitos de insumos. |
| ver remitoinsumo detalle | true | Permite consultar el detalle de un remito de insumos por ID. |
| crear remitoinsumo | false | Permite crear nuevos remitos de insumos. |
| confirmar remitoinsumo | false | Permite confirmar remitos de insumos. |
| anular remitoinsumo | false | Permite anular remitos de insumos. |
| editar remitoinsumo | false | Permite modificar datos de remitos de insumos. |
| borrar remitoinsumo | false | Permite eliminar remitos de insumos. |

### remitoinsumodetalle (5 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver remitoinsumodetalle | true | Permite consultar el listado de detalles de remitos de insumos. |
| ver remitoinsumodetalle detalle | true | Permite consultar el detalle de un ítem de remito de insumos por ID. |
| crear remitoinsumodetalle | false | Permite crear nuevos detalles de remitos de insumos. |
| editar remitoinsumodetalle | false | Permite modificar detalles de remitos de insumos. |
| borrar remitoinsumodetalle | false | Permite eliminar detalles de remitos de insumos. |

### reparacionbien (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver reparacionbien | true | Permite consultar el listado de reparaciones de bienes. |
| ver reparacionbien detalle | true | Permite consultar el detalle de una reparación de bien por ID. |
| crear reparacionbien | false | Permite registrar nuevas reparaciones de bienes. |
| iniciar reparacionbien | false | Permite iniciar reparaciones de bienes. |
| finalizar reparacionbien | false | Permite finalizar reparaciones de bienes. |
| cancelar reparacionbien | false | Permite cancelar reparaciones de bienes. |
| editar reparacionbien | false | Permite modificar datos de reparaciones de bienes. |
| borrar reparacionbien | false | Permite eliminar reparaciones de bienes. |

### responsabilidadoficina (6 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver responsabilidadoficina | true | Permite consultar el listado de responsabilidades de oficina. |
| ver responsabilidadoficina detalle | true | Permite consultar el detalle de una responsabilidad de oficina. |
| crear responsabilidadoficina | false | Permite asignar una nueva responsabilidad de oficina. |
| editar responsabilidadoficina | false | Permite modificar una responsabilidad de oficina. |
| finalizar responsabilidadoficina | false | Permite finalizar la vigencia de una responsabilidad de oficina. |
| borrar responsabilidadoficina | false | Permite eliminar una responsabilidad de oficina. |

### rol (9 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver rol | true | Permite consultar el listado de roles y roles activos. |
| ver rol detalle | true | Permite consultar el detalle de un rol por ID. |
| ver rol dependencias | true | Permite consultar las dependencias asociadas a un rol. |
| crear rol | false | Permite crear nuevos roles. |
| editar rol | false | Permite modificar los datos de un rol. |
| activar rol | false | Permite activar un rol desactivado. |
| desactivar rol | false | Permite desactivar un rol activo. |
| restaurar rol | false | Permite restaurar un rol eliminado logicamente. |
| borrar rol | false | Permite eliminar roles. |

### rolpermiso (4 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver rolpermiso | true | Permite consultar asignaciones de permisos a roles. |
| ver rolpermiso detalle | true | Permite consultar el detalle de una asignacion rol-permiso. |
| crear rolpermiso | false | Permite asignar un permiso a un rol. |
| borrar rolpermiso | false | Permite revocar un permiso asignado a un rol. |

### stockinsumo (3 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver stockinsumo | true | Permite consultar el listado y filtros de stock de insumos. |
| ver stockinsumo detalle | true | Permite consultar el detalle de stock de un insumo. |
| ajustar stockinsumo | false | Permite realizar ajustes trazados de stock de insumos. |

### ubicacion (13 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver ubicacion | true | Permite consultar el listado de ubicaciones y ubicaciones activas. |
| ver ubicacion detalle | true | Permite consultar el detalle de una ubicacion por ID. |
| ver ubicacion estructura | true | Permite consultar la estructura jerarquica de una ubicacion. |
| ver ubicacion dependencias | true | Permite consultar las dependencias asociadas a una ubicacion. |
| crear ubicacion | false | Permite crear nuevas ubicaciones. |
| crear ubicacion oficina | false | Permite crear oficinas asociadas a una ubicacion. |
| crear ubicacion deposito | false | Permite crear depositos asociados a una ubicacion. |
| crear ubicacion bien | false | Permite crear bienes asociados a una ubicacion. |
| editar ubicacion | false | Permite modificar los datos de una ubicacion. |
| activar ubicacion | false | Permite activar una ubicacion desactivada. |
| desactivar ubicacion | false | Permite desactivar una ubicacion activa. |
| restaurar ubicacion | false | Permite restaurar una ubicacion eliminada logicamente. |
| borrar ubicacion | false | Permite eliminar ubicaciones. |

### usuario (8 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver usuario | true | Permite consultar el listado de usuarios. |
| ver usuario perfil | true | Permite consultar el perfil del usuario autenticado. |
| ver usuario detalle | true | Permite consultar el detalle de un usuario por ID. |
| crear usuario | false | Permite crear nuevos usuarios. |
| editar usuario | false | Permite modificar datos de usuarios. |
| deshabilitar usuario | false | Permite deshabilitar y bloquear usuarios. |
| rehabilitar usuario | false | Permite rehabilitar y desbloquear usuarios. |
| borrar usuario | false | Permite eliminar usuarios. |

### usuariorol (4 permisos)

| Acción | puedeVer | Descripción |
| :--- | :---: | :--- |
| ver usuariorol | true | Permite consultar asignaciones de roles a usuarios. |
| ver usuariorol detalle | true | Permite consultar el detalle de una asignacion usuario-rol. |
| crear usuariorol | false | Permite asignar un rol a un usuario. |
| borrar usuariorol | false | Permite revocar un rol asignado a un usuario. |
