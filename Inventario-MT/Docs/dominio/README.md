# Documentación del Dominio — Sistema de Inventario Patrimonial e Insumos

Esta carpeta contiene la auditoría técnica y funcional del dominio del sistema de gestión patrimonial e insumos (`patrimonio-org-be`). Su propósito es servir como referencia viva para el desarrollo progresivo del sistema, distinguiendo con precisión **qué está definido en la documentación**, **qué está efectivamente implementado en el código** y **qué decisiones o circuitos faltan resolver**.

---

## Convención de clasificación

En los documentos de procesos y análisis se utiliza la siguiente clasificación explícita para cada regla, validación o paso operativo:

| Clasificación | Significado |
| --- | --- |
| **Definido** | Respaldado explícitamente por la documentación funcional y de diseño en `Docs/`. |
| **Implementado** | Existe efectivamente en el código actual (`src/db/models/`, `src/db/migrations/`, `src/resources/`). |
| **Propuesto** | Interpretación técnica razonable para completar un circuito, aún no decidida formalmente. |
| **Pendiente** | Requiere una definición funcional o técnica antes de implementarse. |

---

## Índice de documentos

- [modelos.md](./modelos.md): Catálogo completo de los **36 modelos Sequelize**, sus atributos, restricciones, métodos, límites de responsabilidad y diferenciación entre entidades similares (`Auditoria`, `MovimientoBien`, `MovimientoInsumo`, `Remito`, `RemitoInsumo`, `Bien`, `Insumo`, `StockInsumo`, `OrdenCompra`, `Asignacion`, `AutorizacionUso`, `Ubicacion`, etc.).
- [relaciones.md](./relaciones.md): Mapa de relaciones, cardinalidades, claves foráneas compuestas, índices únicos y reglas de integridad referencial (`ON DELETE` / `ON UPDATE`) y restricciones `CHECK` mediante diagramas Mermaid.
- **Procesos de negocio (`procesos/`)**:
  - [Alta de bien](./procesos/alta-de-bien.md)
  - [Asignación y devolución](./procesos/asignacion-y-devolucion.md)
  - [Traslado de bien](./procesos/traslado-de-bien.md)
  - [Emisión y confirmación de remito](./procesos/emision-y-confirmacion-de-remito.md)
  - [Reparación y mantenimiento](./procesos/reparacion-y-mantenimiento.md)
  - [Baja de bien](./procesos/baja-de-bien.md)
  - [Autorización de uso](./procesos/autorizacion-de-uso.md)
  - [Catálogo de marcas, modelos y compatibilidad técnica](./procesos/catalogo-marcas-modelos-y-compatibilidad.md)
  - [Compras, proveedores y órdenes de compra](./procesos/compras-proveedores-y-ordenes-compra.md)
  - [Gestión de insumos, stock y remitos de insumos](./procesos/gestion-de-insumos-stock-y-remitos.md)
  - [Gestión organizacional e infraestructura](./procesos/gestion-organizacional-e-infraestructura.md)
  - [Auditoría y acceso al sistema](./procesos/auditoria-y-acceso.md)

---

## Visión general del dominio y separación conceptual (Opción B)

El dominio está organizado en **cinco subdominios** acoplados entre sí:

1. **Organización**: Modela la estructura institucional (`Empresa`, `Direccion` con jerarquía recursiva), el personal (`Empleado` con jerarquía de supervisión), su pertenencia organizacional (`AdscripcionEmpleado`) y la responsabilidad sobre espacios (`ResponsabilidadOficina`).
2. **Infraestructura**: Modela los espacios físicos donde residen tanto los bienes patrimoniales como los saldos de insumos. `Edificio` agrupa instancias de `Ubicacion` (`EDIFICIO`, `OFICINA`, `DEPOSITO`), mientras que `Oficina` y `Deposito` especializan esas ubicaciones con restricciones compuestas en base de datos.
3. **Inventario Patrimonial y Extensiones**: Modela las unidades serializadas individuales (`Bien`, clasificadas mediante `CategoriaBien` con `naturaleza`), su composición (`ComponenteBien`), sus extensiones específicas (`LineaMovilBien`), sus intervenciones técnicas (`ReparacionBien`), la responsabilidad y permisos sobre ellos (`Asignacion`, `AutorizacionUso`) y su trazabilidad documental e histórica (`Remito`, `RemitoDetalle`, `MovimientoBien`).
4. **Catálogo Técnico, Compras e Insumos**: Normaliza marcas (`Marca`) y modelos técnicos (`Modelo` con especificaciones base JSON), proveedores (`Proveedor`), documentos de adquisición (`OrdenCompra`) y consumibles fungibles (`Insumo`, incluyendo tóners y cartuchos originales/genéricos), su compatibilidad N:M con equipos (`CompatibilidadModeloInsumo`), saldos físicos por ubicación (`StockInsumo`), comprobantes de insumos (`RemitoInsumo`, `RemitoInsumoDetalle`) y su bitácora histórica inmutable (`MovimientoInsumo`).
5. **Acceso y Auditoría**: Modela la identidad digital (`Usuario` vinculado 1:1 a `Empleado`), el control de acceso basado en roles (`Rol`, `Permiso`, `UsuarioRol`, `RolPermiso`), las sesiones (`Session`) y la bitácora técnica transversal (`Auditoria`).

### Permisos de API por recurso

Las rutas con autorización RBAC requieren un permiso específico en formato `acción recurso` (por ejemplo, `ver empleado` o `editar remito`). Como valores iniciales, `ADMIN` recibe `ver`/`crear`/`editar`/`borrar` sobre todos los recursos; `DIRECTOR` y `EMPLEADO` reciben `ver`; y `ENCARGADO`, `ver` y `editar`. Es una autorización a nivel de endpoint: no reemplaza reglas de alcance por registro ni de protección de campos. Las rutas públicas, las que usan clave de servicio y el cierre autenticado de la propia sesión quedan fuera de esta matriz.

### Frontera entre `Bien` (serializado) e `Insumo` (fungible por cantidad)

Bajo la **Opción B de arquitectura**, los bienes patrimoniales y los insumos consumibles comparten el marco institucional (`Empresa`, `CategoriaBien`, `Ubicacion`, `Marca`, `Modelo`, `Proveedor`, `OrdenCompra`), pero **mantienen circuitos documentales y operativos estrictamente separados**:

- **`Bien` + `Remito` + `RemitoDetalle` + `MovimientoBien`**: Opera sobre activos **individuales no fungibles** identificados por `numeroPatrimonio` y `mtEquipo`, con estado propio (`DISPONIBLE`, `ASIGNADO`, `EN_REPARACION`, `BAJA`) y tenencia vigente única (`Asignacion`).
- **`Insumo` + `StockInsumo` + `RemitoInsumo` + `RemitoInsumoDetalle` + `MovimientoInsumo`**: Opera sobre elementos **fungibles administrados por cantidad** (`cantidad >= 0` por `Ubicacion`), cuyas entregas de consumo (`ENTREGA`) descuentan saldo físico e imputan un destinatario (`Empleado`, `Oficina` o `Direccion`) sin generar asignaciones patrimoniales individuales.

---

## Estado real del sistema (resumen ejecutivo)

- **Capa de datos (Modelos y Migraciones)**: Los **36 modelos Sequelize** y las **7 migraciones** (`src/db/migrations/`) están estructurados con claves foráneas simples y compuestas, restricciones `CHECK` en MySQL 8.0, índices únicos funcionales y métodos de dominio orientados a objetos.
- **Capa de recursos (`src/resources/`)**: Existen **38 carpetas de recursos** (`36` asociadas a modelos más `health` y `log`), todas integradas con `executeWithTraceability` para registro transaccional en `Auditoria` (excluyendo `Auditoria`, `MovimientoBien` y `MovimientoInsumo` en `NON_AUDITED_MODELS`), listas blancas `camposEditables` y borrado lógico protegido con `REPEATABLE_READ` + `LOCK.UPDATE`.
- **Orquestación transaccional implementada**:
  - En el subdominio de **Insumos**, la confirmación de `RemitoInsumo` (`PUT /api/remitoinsumo/:id/confirmar`) y el ajuste directo de stock (`POST /api/stockinsumo/ajustar`) ya están **completamente orquestados en una única transacción** (bloqueo `FOR UPDATE` sobre `StockInsumo`, validación de saldo suficiente, actualización de existencias, creación de `MovimientoInsumo` y registro en `Auditoria`).
  - En el subdominio **Patrimonial**, `BienService` registra `MovimientoBien` y `Auditoria` en altas, traslados directos y cambios de estado, mientras que la orquestación integral al confirmar un `Remito` patrimonial sobre múltiples bienes/asignaciones permanece documentada para evolución progresiva.
