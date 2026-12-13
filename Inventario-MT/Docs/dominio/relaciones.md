# Mapa de Relaciones del Dominio

Este documento refleja las asociaciones, cardinalidades, claves foráneas simples y compuestas, restricciones `UNIQUE` y restricciones `CHECK` definidas efectivamente en `src/db/models/init-models.js` y respaldadas por las migraciones en `src/db/migrations/`.

---

## 1. Subdominio Organización

```mermaid
erDiagram
    EMPRESA ||--o{ DIRECCION : "tiene direcciones"
    DIRECCION ||--o{ DIRECCION : "subdirecciones (direccionPadreId)"
    DIRECCION ||--o{ ADSCRIPCION_EMPLEADO : "registra adscripciones"
    DIRECCION ||--o{ OFICINA : "agrupa oficinas"
    EMPLEADO ||--o{ EMPLEADO : "subordinados (superiorId)"
    EMPLEADO ||--o{ ADSCRIPCION_EMPLEADO : "tiene historial adscripcion"
    EMPLEADO ||--o{ RESPONSABILIDAD_OFICINA : "es responsable"
    OFICINA ||--o{ ADSCRIPCION_EMPLEADO : "referencia opcional"
    OFICINA ||--o{ RESPONSABILIDAD_OFICINA : "tiene responsables"
```

---

## 2. Subdominio Infraestructura

```mermaid
erDiagram
    EMPRESA ||--o{ EDIFICIO : "posee edificios"
    EDIFICIO ||--o{ UBICACION : "contiene ubicaciones"
    EDIFICIO ||--o{ OFICINA : "aloja oficinas"
    EDIFICIO ||--o{ DEPOSITO : "aloja depositos"
    UBICACION ||--o| OFICINA : "especializa (tipo OFICINA) - 1:1"
    UBICACION ||--o| DEPOSITO : "especializa (tipo DEPOSITO) - 1:1"
    DIRECCION ||--o{ OFICINA : "pertenece a"
```

> **Nota técnica**: En MySQL (`20261128000001-dominio-patrimonial-estructural.js`), `oficinas` y `depositos` tienen una clave foránea compuesta `(ubicacion_id, edificio_id, tipo_ubicacion)` hacia `ubicaciones(id, edificio_id, tipo)` acompañada de un `CHECK` que garantiza que una oficina solo apunte a una ubicación de tipo `OFICINA` y un depósito a una de tipo `DEPOSITO`, en el mismo edificio.

> [!WARNING]
> **Cardinalidad restaurada `Ubicacion` ↔ `Oficina` / `Deposito`**:
> - `20261203000002-remover-unicidad-oficina-deposito.js` fue correctivo histórico y eliminó los índices únicos.
> - La migración forward posterior divide ubicaciones compartidas, conserva las originales para historia y vuelve a crear `UNIQUE(ubicacion_id)` en `oficinas` y `depositos`.
> - El índice sigue aplicando a filas soft-deleted, por lo que una ubicación también queda ocupada después de eliminar lógicamente su Oficina/Deposito.
> - Ver el análisis completo en [auditoria-ubicaciones-oficinas-depositos.md](../auditorias/auditoria-ubicaciones-oficinas-depositos.md).

---

## 3. Subdominio Inventario Patrimonial y Extensiones

```mermaid
erDiagram
    EMPRESA ||--o{ CATEGORIA_BIEN : "define categorias"
    CATEGORIA_BIEN ||--o{ CATEGORIA_BIEN : "subcategorias (categoriaPadreId)"
    CATEGORIA_BIEN ||--o{ BIEN : "clasifica"
    UBICACION ||--o{ BIEN : "aloja fisicamente"
    MARCA ||--o{ BIEN : "identifica"
    MODELO ||--o{ BIEN : "especifica"
    ORDEN_COMPRA ||--o{ BIEN : "respalda alta opcional"

    BIEN ||--o{ ASIGNACION : "tiene historial asignacion"
    BIEN ||--o{ AUTORIZACION_USO : "tiene autorizados"
    BIEN ||--o{ REPARACION_BIEN : "registra reparaciones"
    BIEN ||--o{ LINEA_MOVIL_BIEN : "tiene lineas/chips"
    BIEN ||--o{ COMPONENTE_BIEN : "como bienPadreId"
    BIEN ||--o{ COMPONENTE_BIEN : "como bienComponenteId"

    EMPLEADO ||--o{ ASIGNACION : "destinatario opcional"
    OFICINA ||--o{ ASIGNACION : "destinatario opcional"
    DIRECCION ||--o{ ASIGNACION : "destinatario opcional"
    EMPLEADO ||--o{ AUTORIZACION_USO : "empleado autorizado"
    EMPLEADO ||--o{ REPARACION_BIEN : "tecnico asignado"
    PROVEEDOR ||--o{ REPARACION_BIEN : "proveedorRegistrado opcional"
```

---

## 4. Trazabilidad Documental e Histórica Patrimonial (`Remito` y `MovimientoBien`)

> `RemitoDetalle.tipoOperacion` y `MovimientoBien.tipoMovimiento` comparten el ENUM `TIPOS_OPERACION_PATRIMONIAL`: `ALTA`, `ASIGNACION`, `DEVOLUCION`, `TRASLADO`, `CAMBIO_ESTADO`, `BAJA` y `TRASPASO_RESPONSABILIDAD` (agregado en `20261212000002-agregar-traspaso-responsabilidad-enum.js`). En `TRASPASO_RESPONSABILIDAD` las ubicaciones anterior y nueva coinciden y `asignacionNuevaId` referencia la asignación institucional vigente de la oficina (que no se cierra).

```mermaid
erDiagram
    EMPLEADO ||--o{ REMITO : "emisor (empleadoEmisorId)"
    EMPLEADO ||--o{ REMITO : "receptor (empleadoReceptorId)"
    ORDEN_COMPRA ||--o{ REMITO : "ordenCompraId opcional"
    REMITO ||--|{ REMITO_DETALLE : "contiene detalles"
    BIEN ||--o{ REMITO_DETALLE : "operado en detalle"
    ASIGNACION ||--o{ REMITO_DETALLE : "asignacionAnteriorId"
    ASIGNACION ||--o{ REMITO_DETALLE : "asignacionNuevaId"
    UBICACION ||--o{ REMITO_DETALLE : "ubicacionAnteriorId"
    UBICACION ||--o{ REMITO_DETALLE : "ubicacionNuevaId"

    BIEN ||--o{ MOVIMIENTO_BIEN : "historial cronologico"
    REMITO ||--o{ MOVIMIENTO_BIEN : "respaldo opcional"
    REMITO_DETALLE ||--o{ MOVIMIENTO_BIEN : "detalle opcional"
    EMPLEADO ||--o{ MOVIMIENTO_BIEN : "ejecutor/responsable"
    UBICACION ||--o{ MOVIMIENTO_BIEN : "ubicacionAnteriorId"
    UBICACION ||--o{ MOVIMIENTO_BIEN : "ubicacionNuevaId"
```

---

## 5. Subdominio Catálogo Técnico, Compras e Insumos

```mermaid
erDiagram
    MARCA ||--o{ MODELO : "fabrica"
    CATEGORIA_BIEN ||--o{ MODELO : "clasifica"
    CATEGORIA_BIEN ||--o{ INSUMO : "clasifica"
    MARCA ||--o{ INSUMO : "identifica opcional"
    MODELO ||--o{ INSUMO : "especifica opcional"

    EMPRESA ||--o{ ORDEN_COMPRA : "emite"
    PROVEEDOR ||--o{ ORDEN_COMPRA : "abastece"

    MODELO ||--o{ COMPATIBILIDAD_MODELO_INSUMO : "admite"
    INSUMO ||--o{ COMPATIBILIDAD_MODELO_INSUMO : "compatible con"

    INSUMO ||--o{ STOCK_INSUMO : "saldo en"
    UBICACION ||--o{ STOCK_INSUMO : "aloja"

    EMPLEADO ||--o{ REMITO_INSUMO : "emisor / receptor"
    ORDEN_COMPRA ||--o{ REMITO_INSUMO : "ordenCompraId opcional"
    REMITO_INSUMO ||--|{ REMITO_INSUMO_DETALLE : "contiene detalles"
    INSUMO ||--o{ REMITO_INSUMO_DETALLE : "detallado en"
    UBICACION ||--o{ REMITO_INSUMO_DETALLE : "ubicacionAnteriorId / ubicacionNuevaId"
    EMPLEADO ||--o{ REMITO_INSUMO_DETALLE : "empleadoDestinoId XOR"
    OFICINA ||--o{ REMITO_INSUMO_DETALLE : "oficinaDestinoId XOR"
    DIRECCION ||--o{ REMITO_INSUMO_DETALLE : "direccionDestinoId XOR"

    INSUMO ||--o{ MOVIMIENTO_INSUMO : "kardex inmutable"
    REMITO_INSUMO ||--o{ MOVIMIENTO_INSUMO : "respaldo opcional"
    REMITO_INSUMO_DETALLE ||--o{ MOVIMIENTO_INSUMO : "detalle opcional"
    ORDEN_COMPRA ||--o{ MOVIMIENTO_INSUMO : "ordenCompraId opcional"
    EMPLEADO ||--o{ MOVIMIENTO_INSUMO : "operador / empleadoDestinoId"
    UBICACION ||--o{ MOVIMIENTO_INSUMO : "ubicacionAnteriorId / ubicacionNuevaId"
    OFICINA ||--o{ MOVIMIENTO_INSUMO : "oficinaDestinoId"
    DIRECCION ||--o{ MOVIMIENTO_INSUMO : "direccionDestinoId"
```

---

## 6. Subdominio Acceso y Auditoría

```mermaid
erDiagram
    EMPLEADO ||--o| USUARIO : "tiene cuenta (0..1)"
    USUARIO ||--o{ USUARIO_ROL : "vinculos"
    ROL ||--o{ USUARIO_ROL : "vinculos"
    ROL ||--o{ ROL_PERMISO : "vinculos"
    PERMISO ||--o{ ROL_PERMISO : "vinculos"
    USUARIO ||--o{ AUDITORIA : "ejecuta acciones"
```

- `Session` (`sessions`) no tiene asociaciones declaradas en `init-models.js`.
- `Auditoria` (`auditorias`) no tiene claves foráneas hacia las entidades auditadas; utiliza referencia genérica (`entidadTipo`, `entidadId`).

---

## 7. Claves Foráneas Compuestas, Restricciones `UNIQUE` y `CHECK` (MySQL 8.0)

### 7.1 Índices únicos compuestos y de negocio (`20261202000001` y `20261202000002`)

| Tabla | Nombre | Columnas | Propósito |
| --- | --- | --- | --- |
| `marcas` | `nombre` (unique) | `(nombre)` | Evitar marcas duplicadas. |
| `modelos` | `uq_modelos_marca_nombre` | `(marca_id, nombre)` | Unicidad del nombre de modelo dentro de su marca. |
| `modelos` | `uq_modelos_id_marca` | `(id, marca_id)` | Requisito físico de InnoDB para ser destino de FKs compuestas desde `bienes` e `insumos`. |
| `proveedores` | `cuit` (unique) | `(cuit)` | Unicidad fiscal de CUIT cuando se informa. |
| `ordenes_compra` | `uq_ordenes_compra_empresa_numero` | `(empresa_id, numero)` | Unicidad de numeración de OC dentro de cada empresa. |
| `insumos` | `uq_insumos_codigo` | `(codigo)` | Código maestro único por insumo. |
| `compatibilidades_modelos_insumos` | `uq_compatibilidades_modelo_insumo` | `(modelo_id, insumo_id)` | Evitar vínculos N:M duplicados entre un mismo modelo e insumo. |
| `stocks_insumos` | `uq_stocks_insumos_insumo_ubicacion` | `(insumo_id, ubicacion_id)` | Garantizar un único registro de saldo por insumo y ubicación física. |
| `ubicaciones` | `uq_ubicaciones_id_edificio_tipo` | `(id, edificio_id, tipo)` | Requisito físico de InnoDB para ser destino de las FKs compuestas desde `oficinas` y `depositos`. |
| `oficinas` / `depositos` | `ubicacion_id` (unique) | `(ubicacion_id)` | Restaurado por la migración forward; incluye filas soft-deleted y una ubicación no puede reutilizarse. |
| `remitos_insumos` | `uq_remitos_insumos_numero` | `(numero)` | Numeración única de comprobantes de insumos. |

### 7.2 Claves foráneas compuestas

| Tabla origen | Nombre FK | Columnas origen → destino | `onDelete` / `onUpdate` | Propósito |
| --- | --- | --- | --- | --- |
| `oficinas` | `fk_oficinas_ubicacion_edificio_tipo` | `(ubicacion_id, edificio_id, tipo_ubicacion) -> ubicaciones(id, edificio_id, tipo)` | `RESTRICT` / `RESTRICT` | Garantizar que la oficina referencie una ubicación `OFICINA` del mismo edificio. |
| `depositos` | `fk_depositos_ubicacion_edificio_tipo` | `(ubicacion_id, edificio_id, tipo_ubicacion) -> ubicaciones(id, edificio_id, tipo)` | `RESTRICT` / `RESTRICT` | Garantizar que el depósito referencie una ubicación `DEPOSITO` del mismo edificio. |
| `bienes` | `fk_bienes_modelo_marca` | `(modelo_id, marca_id) -> modelos(id, marca_id)` | `RESTRICT` / `RESTRICT` | Impedir asignar a un bien un modelo cuya marca no coincida con `bienes.marca_id`. |
| `insumos` | `fk_insumos_modelo_marca` | `(modelo_id, marca_id) -> modelos(id, marca_id)` | `RESTRICT` / `RESTRICT` | Impedir asignar a un insumo un modelo cuya marca no coincida con `insumos.marca_id`. |

### 7.3 Restricciones `CHECK` incorporadas para Catálogo Técnico e Insumos

| Tabla | Constraint | Regla garantizada en MySQL 8.0 |
| --- | --- | --- |
| `bienes` | `chk_bienes_modelo_requiere_marca` | `modelo_id IS NULL OR marca_id IS NOT NULL` |
| `insumos` | `chk_insumos_modelo_requiere_marca` | `modelo_id IS NULL OR marca_id IS NOT NULL` |
| `insumos` | `chk_insumos_toner_impresion` | Si `tipo_insumo = 'TONER_CARTUCHO'`, exige `tipo_impresion IS NOT NULL`; en otros tipos exige `tipo_impresion IS NULL AND color_toner IS NULL`. |
| `stocks_insumos` | `chk_stocks_insumos_cantidad_no_negativa` | `cantidad >= 0` |
| `remitos_insumos` | `chk_remitos_insumos_motivo_anulacion` | Si `estado = 'ANULADO'`, exige `motivo_anulacion` no vacío. |
| `remito_insumo_detalles` | `chk_remito_insumo_detalles_coherencia` | Exige `cantidad > 0` y coherencia estricta de ubicaciones y destinatario XOR (`empleado_destino_id`, `oficina_destino_id`, `direccion_destino_id`) según `tipo_operacion` (`INGRESO`, `TRASLADO`, `ENTREGA`, `DEVOLUCION`, `BAJA`). |
| `movimientos_insumos` | `chk_movimientos_insumos_cantidad` | `cantidad > 0` |

---

## 8. Reglas de integridad referencial (`ON DELETE` / `ON UPDATE`)

El sistema sigue un criterio estricto de preservación histórica y compatibilidad con MySQL 8.0 (`Error 3823`):

| Grupo de relaciones | `onDelete` | `onUpdate` | Propósito |
| --- | --- | --- | --- |
| Relaciones estructurales, de compras, stock y trazabilidad estándar (`RESTRICT` en `init-models.js`) | `RESTRICT` | `CASCADE` | Impedir borrados físicos que destruyan historial patrimonial, documental, de compras o de insumos. |
| Columnas FK que participan en restricciones `CHECK`, índices funcionales o FKs compuestas (`RESTRICT_CHECK` en `init-models.js`: ej. `modelos.marca_id`, `bienes.marca_id`, `bienes.modelo_id`, `insumos.marca_id`, `insumos.modelo_id`, ubicaciones/destinatarios en `remito_insumo_detalles`, `asignaciones`, `remito_detalles`) | `RESTRICT` | `RESTRICT` | Cumplir la restricción de MySQL 8.0 que prohíbe `ON UPDATE CASCADE` / `SET NULL` sobre columnas evaluadas en `CHECK` constraints o claves compuestas. |
| Tablas puente RBAC (`UsuarioRol`, `RolPermiso`) | `CASCADE` | `CASCADE` | Permitir desvincular asignaciones de roles y permisos al eliminar un vínculo de seguridad. |
