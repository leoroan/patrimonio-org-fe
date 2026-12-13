# Proceso: Compras, Proveedores y Órdenes de Compra

## 1. Objetivo del proceso
Administrar el padrón de proveedores externos (`Proveedor`) y las órdenes de compra institucionales (`OrdenCompra`), proveyendo trazabilidad documental de origen tanto para el alta de bienes patrimoniales (`Bien`, `Remito`) como para la recepción de insumos consumibles (`RemitoInsumo`, `MovimientoInsumo`) y servicios de reparación (`ReparacionBien`).

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Proveedor` | Padrón de proveedores (`razonSocial`, `nombreFantasia`, `cuit` único opcional, datos de contacto, `activo`, `paranoid: true`). | **Definido** + **Implementado** |
| `OrdenCompra` | Documento administrativo de adquisición emitido por una `Empresa` a un `Proveedor` (`numero` único por empresa, `fecha`, `expediente`, `estado`: `VIGENTE` \| `CERRADA` \| `ANULADA`). | **Definido** + **Implementado** |
| `Empresa` | Entidad institucional emisora de la `OrdenCompra`. | **Implementado** |
| `Bien` / `Remito` | Vinculan opcionalmente `ordenCompraId` y `remitoProveedor` en altas e ingresos patrimoniales. | **Definido** + **Implementado** |
| `RemitoInsumo` / `MovimientoInsumo` | Vinculan opcionalmente `ordenCompraId` y `remitoProveedor` en ingresos de stock de insumos, propagando `ordenCompraId` al kardex inmutable al confirmar. | **Definido** + **Implementado** |
| `ReparacionBien` | Vincula opcionalmente `proveedorId` (`as: "proveedorRegistrado"`) sin perder compatibilidad con el campo libre `proveedor`. | **Definido** + **Implementado** |
| `Auditoria` | Registra la creación, modificación, cierre, anulación y eliminación protegida de proveedores y órdenes de compra. | **Definido** + **Implementado** |

---

## 3. Secuencia lógica de intervención

1. **Registro de `Proveedor`**:
   - Dar de alta el proveedor (`POST /api/proveedor/nuevo`) validando formato y unicidad de `cuit` cuando se informa. **[Implementado]**
2. **Emisión de `OrdenCompra` (`VIGENTE`)**:
   - Crear la orden de compra (`POST /api/ordencompra/nuevo`) asociada a `empresaId` y `proveedorId` con estado inicial `VIGENTE`. **[Implementado]**
3. **Recepción de bienes o insumos asociados a la compra**:
   - **Bienes patrimoniales**: registrar `Bien` (`POST /api/bien/nuevo`) y/o `Remito` (`POST /api/remito/nuevo`) referenciando `ordenCompraId` y `remitoProveedor` (número de remito externo del proveedor). **[Implementado]**
   - **Insumos consumibles**: emitir y confirmar `RemitoInsumo` (`POST /api/remitoinsumo/nuevo` → `PUT /api/remitoinsumo/:id/confirmar`) con detalles `INGRESO`, referenciando `ordenCompraId` y `remitoProveedor`. Al confirmarse, cada `MovimientoInsumo` conserva `ordenCompraId`. **[Implementado]**
4. **Cierre o Anulación de `OrdenCompra`**:
   - Una vez completada la recepción, ejecutar `PUT /api/ordencompra/:id/cerrar` (`VIGENTE -> CERRADA`). **[Implementado]**
   - Si la compra queda sin efecto, ejecutar `PUT /api/ordencompra/:id/anular` (`VIGENTE -> ANULADA`). **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Unicidad de `numero` por `Empresa`**: `uq_ordenes_compra_empresa_numero` garantiza que no existan dos órdenes de compra con el mismo número dentro de una misma empresa. **[Implementado]**
- **Validación de CUIT en `Proveedor`**: Si se informa `cuit`, debe ser único y respetar el formato `XX-XXXXXXXX-X` o `11` dígitos numéricos. **[Implementado]**
- **Inmutabilidad de órdenes cerradas o anuladas**:
  - `OrdencompraService.update` solo permite editar órdenes en estado `VIGENTE`. **[Implementado]**
  - `CERRADA` y `ANULADA` son estados terminales en la matriz de transiciones de `OrdenCompra`. **[Implementado]**
- **Borrado protegido por dependencias**:
  - `ProveedorDAO.eliminarSiSinDependencias` bloquea el borrado lógico (y prohíbe `force: true`) si existen `ordenesCompra` o `reparacionesBienes` asociadas, indicando que debe desactivarse. **[Implementado]**
  - `OrdencompraDAO.eliminarSiSinDependencias` bloquea la eliminación si existen `bienes`, `remitos`, `remitosInsumos` o `movimientosInsumos` vinculados. **[Implementado]**
- **No obligatoriedad en ingresos no contractuales**: `ordenCompraId` es opcional en `Bien`, `Remito` y `RemitoInsumo`, permitiendo operar ingresos por caja chica, donaciones o transferencias entre organismos. **[Definido]** + **[Implementado]**

---

## 5. Información que debería registrarse

- `Proveedor`: `razonSocial`, `nombreFantasia`, `cuit`, `email`, `telefono`, `domicilio`, `contacto`, `observaciones`, `activo`. **[Implementado]**
- `OrdenCompra`: `empresaId`, `proveedorId`, `numero`, `fecha`, `expediente`, `descripcion`, `estado`, `observaciones`. **[Implementado]**
- En documentos/activos receptores (`Bien`, `Remito`, `RemitoInsumo`): `ordenCompraId`, `remitoProveedor`. **[Implementado]**
- `Auditoria`: registro de `CREATE`, `UPDATE`, `DELETE`, `CERRAR`, `ANULAR`. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

- En `ProveedorService` y `OrdencompraService`, todas las escrituras, bloqueos de verificación de dependencias (`REPEATABLE_READ` + `LOCK.UPDATE`), cambios de estado (`cerrar`, `anular`) y registros en `Auditoria` se ejecutan atómicamente mediante `executeWithTraceability`. **[Implementado]**
