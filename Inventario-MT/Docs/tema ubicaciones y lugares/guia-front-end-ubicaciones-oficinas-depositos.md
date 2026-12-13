# Guía frontend: Oficinas, Depósitos y Ubicaciones

## Contrato actual de altas

Las rutas siguen exigiendo autenticación JWT y los permisos indicados.

### Crear Oficina

`POST /api/oficina/nuevo`

Permiso: `crear oficina`.

Payload mínimo recomendado:

```json
{
  "edificioId": 1,
  "direccionId": 10,
  "nombre": "Oficina de Compras",
  "numero": "204",
  "piso": "2",
  "internoTelefonico": "1204",
  "activo": true
}
```

`ubicacionId` es opcional. Si se omite, el backend crea una `Ubicacion` tipo `OFICINA` en la misma transacción. Su `nombre` será el nombre de la oficina y `piso` tomará el valor de `piso`.

Ejemplo con ubicación explícita:

```json
{
  "edificioId": 1,
  "direccionId": 10,
  "ubicacionId": 55,
  "nombre": "Oficina de Compras",
  "piso": "2"
}
```

Una ubicación explícita debe:

- existir y estar activa;
- tener `tipo = OFICINA`;
- pertenecer al mismo `edificioId`;
- no estar asociada a ninguna Oficina, incluida una Oficina eliminada lógicamente.

Si falla alguno de estos controles, la API responde un error estándar HTTP 400/409 y no crea la Oficina.

### Crear Depósito

`POST /api/deposito/nuevo`

Permiso: `crear deposito`.

```json
{
  "edificioId": 1,
  "nombre": "Depósito Central",
  "codigo": "DEP-CENTRAL",
  "descripcion": "Depósito de repuestos",
  "activo": true
}
```

`ubicacionId` es opcional. Si se omite, el backend crea una `Ubicacion` tipo `DEPOSITO`, con el mismo `edificioId` y el nombre del depósito. Una ubicación explícita debe estar activa, ser `DEPOSITO`, pertenecer al mismo edificio y no estar asociada a otro Depósito (ni uno eliminado lógicamente).

El modelo `Deposito` no tiene campo de piso, por lo que la ubicación automática queda con `piso: null`. Si la pantalla necesita registrar piso/sector/descripcion, puede seguir creando una `Ubicacion` por depósito y enviar su `ubicacionId`; no reutilices una ubicación como plantilla para varios depósitos.

En Oficina, `piso` se copia a `Ubicacion.piso` al crear. Hoy ambos campos siguen existiendo y actualizar `Oficina.nombre` o `Oficina.piso` no sincroniza automáticamente la ubicación. Si la pantalla edita esos datos y muestra la entidad física, debe actualizar también la `Ubicacion` asociada; no asumas sincronización posterior.

## Respuesta y consulta

Las altas devuelven el registro creado, incluyendo `ubicacionId`. Ejemplo de forma esperada:

```json
{
  "data": {
    "id": 123,
    "edificioId": 1,
    "direccionId": 10,
    "ubicacionId": 77,
    "tipoUbicacion": "OFICINA",
    "nombre": "Oficina de Compras",
    "piso": "2",
    "activo": true
  }
}
```

La envoltura real puede seguir el formato común `sendSuccess`; el frontend debe leer el payload existente de la API y no asumir otro.

Para mostrar el lugar resuelto:

- `GET /api/oficina/:id`
- `GET /api/oficina/:id/estructura` devuelve estructura de Oficina; útil para adscripciones, responsabilidades y asignaciones.
- `GET /api/deposito/:id`
- `GET /api/ubicacion/:id`
- `GET /api/ubicacion/:id/estructura`

Cada registro debe mostrar su propia ubicación mediante `ubicacionId`. La respuesta de la ubicación incluye `edificioId`, `tipo`, `nombre`, `piso`, `sector`, `descripcion` y `activo`.

## Compatibilidad con altas anidadas

También existen altas por padres:

- `POST /api/edificio/:id/oficinas`
- `POST /api/edificio/:id/depositos`
- `POST /api/direccion/:id/oficinas`
- `POST /api/ubicacion/:id/oficinas`
- `POST /api/ubicacion/:id/depositos`

En estas rutas, `ubicacionId` explícito en el cuerpo debe coincidir o ser válido según el contexto; no se debe enviar un ID ajeno ni reutilizado. Para evitar ambigüedad, el frontend puede usar preferentemente `POST /api/oficina/nuevo` y `POST /api/deposito/nuevo`.

## Migración manual pendiente

La migración forward divide ubicaciones compartidas y:

- reapunta un `Bien` solo si una única asignación activa identifica directamente una Oficina, o si su empleado tiene exactamente una AdscripcionEmpleado activa con una Oficina;
- deja sin cambios los bienes con asignación ambigua, dirección, sin asignación o sin una adscripción inequívoca;
- no redistribuye `StockInsumo`; los saldos agregados de ubicaciones compartidas requieren conciliación manual;
- conserva las ubicaciones históricas originales;
- no crea `MovimientoBien` ni eventos físicos artificiales.

Después de migrar, el frontend debe mostrar el `ubicacionId`/`ubicacion` actual tal como viene del backend. Los registros no reconciliados siguen usando su ubicación legacy y deberán identificarse manualmente antes de editar su asignación o ubicación. Los saldos de `StockInsumo` compartidos por varios depósitos tampoco se redistribuyen automáticamente: deben conciliarse manualmente.

La migración es parcialmente irreversible: al revertirla se quitan las restricciones `UNIQUE`, pero se conservan las ubicaciones individuales y las ubicaciones corregidas de bienes, porque los valores anteriores no se pueden reconstruir de forma segura.

Antes de aplicarla en producción, hacer backup y probarla en staging. Ejecutarla con escrituras pausadas para evitar que una instancia del backend anterior vuelva a asociar varias oficinas al mismo lugar mientras se restaura el índice único.
