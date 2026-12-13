# Proceso: Catálogo de Marcas, Modelos y Compatibilidad Técnica

## 1. Objetivo del proceso
Estandarizar el catálogo de fabricantes (`Marca`), modelos técnicos de equipamiento (`Modelo`), naturaleza de categorías (`CategoriaBien`) y fichas de consumibles (`Insumo`), permitiendo vincular de forma explícita qué insumos (por ejemplo, tóners originales o genéricos) son compatibles con cada modelo de equipo y consultar su disponibilidad en tiempo real.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `CategoriaBien` | Clasifica jerárquicamente bienes, modelos e insumos diferenciando su `naturaleza` (`PATRIMONIAL`, `CONSUMIBLE`, `MIXTA`). | **Definido** + **Implementado** |
| `Marca` | Catálogo único de fabricantes (`nombre` único, `activo`, `paranoid: true`). | **Definido** + **Implementado** |
| `Modelo` | Especificación técnica de equipo por `Marca` y `CategoriaBien` (`codigoFabricante`, `especificacionesBase` JSON, `paranoid: true`). | **Definido** + **Implementado** |
| `Insumo` | Catálogo de artículos fungibles (`codigo` único, `tipoInsumo`, `unidadMedida`, `esGenerico`, `tipoImpresion`, `colorToner`, `stockMinimo`, `paranoid: true`). | **Definido** + **Implementado** |
| `CompatibilidadModeloInsumo` | Tabla de relación explícita N:M entre `Modelo` e `Insumo` con `observaciones` opcionales. | **Definido** + **Implementado** |
| `Bien` | Equipo patrimonial asociado opcionalmente a un `Modelo`, desde el cual se consultan directamente sus insumos compatibles y saldos de stock. | **Definido** + **Implementado** |
| `StockInsumo` | Provee los saldos físicos por `Ubicacion` al consultar compatibilidades de un modelo o de un bien. | **Definido** + **Implementado** |
| `Auditoria` | Registra altas, actualizaciones, cambios de estado y eliminaciones protegidas en el catálogo. | **Definido** + **Implementado** |

---

## 3. Secuencia lógica de intervención

1. **Clasificación (`CategoriaBien`)**:
   - Definir categorías con `naturaleza`: `PATRIMONIAL` (equipos serializados), `CONSUMIBLE` (insumos fungibles) o `MIXTA` (ramas generales como *Informática* o *Impresión*). **[Implementado]**
2. **Alta de `Marca` y `Modelo`**:
   - Registrar la `Marca` (`POST /api/marca/nuevo`) y sus `Modelo` asociados (`POST /api/modelo/nuevo` o `POST /api/marca/:id/modelos`). **[Implementado]**
3. **Alta de `Insumo`**:
   - Registrar el consumible (`POST /api/insumo/nuevo`) indicando `codigo`, `nombre`, `categoriaBienId`, `tipoInsumo`, `unidadMedida`, `stockMinimo` y, si es `TONER_CARTUCHO`, `tipoImpresion` (`BN`, `COLOR`, `AMBOS`), `colorToner` y `esGenerico` (`true`/`false`). **[Implementado]**
4. **Vinculación de compatibilidad (`CompatibilidadModeloInsumo`)**:
   - Vincular uno o más `Insumo` compatibles con un `Modelo` (`POST /api/compatibilidadmodeloinsumo/nuevo`), validando que ambos existan y estén activos y que no se duplique el par `(modeloId, insumoId)`. **[Implementado]**
5. **Consulta operativa de insumos compatibles y stock**:
   - Desde un modelo: `GET /api/modelo/:id/insumos-compatibles`. **[Implementado]**
   - Desde un bien patrimonial concreto (ej. una impresora instalada en una oficina): `GET /api/bien/:id/insumos-compatibles` retorna todos los insumos compatibles (originales y alternativos/genéricos) incluyendo su `marca` y sus saldos `stocks` por `ubicacion`. **[Implementado]**
   - Búsqueda específica de tóners: `GET /api/insumo/toners?tipoImpresion=BN&esGenerico=false`. **[Implementado]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Coherencia entre `marcaId` y `modeloId` en `Bien` e `Insumo`**:
  - Si en `BienService` o `InsumoService` se informa `modeloId` sin `marcaId`, el servicio resuelve y asigna automáticamente `marcaId = modelo.marcaId`. **[Implementado]**
  - Si se informan ambos y `modelo.marcaId !== marcaId`, el servicio rechaza la operación con `400 BadRequest`. **[Implementado]**
  - En MySQL 8.0, el índice único `uq_modelos_id_marca` `(id, marca_id)`, las FKs compuestas `fk_bienes_modelo_marca` y `fk_insumos_modelo_marca` (`RESTRICT` / `RESTRICT`) y los `CHECK` `chk_bienes_modelo_requiere_marca` y `chk_insumos_modelo_requiere_marca` blindan esta regla a nivel físico. **[Implementado]**
- **Regla específica de tóners y cartuchos (`chk_insumos_toner_impresion`)**:
  - Si `tipoInsumo === 'TONER_CARTUCHO'`, `tipoImpresion` (`BN`, `COLOR` o `AMBOS`) es obligatorio. **[Implementado]**
  - Si `tipoInsumo !== 'TONER_CARTUCHO'`, `tipoImpresion` y `colorToner` deben ser `NULL`. **[Implementado]**
- **Unicidad de compatibilidad**: `uq_compatibilidades_modelo_insumo` impide registrar dos veces el mismo insumo para el mismo modelo, y el servicio exige que tanto `Modelo` como `Insumo` estén activos al crear el vínculo. **[Implementado]**
- **Eliminación lógica protegida**: `Marca`, `Modelo` e `Insumo` son `paranoid: true`, bloquean `force: true` en su servicio e implementan `eliminarSiSinDependencias` (`REPEATABLE_READ` + `LOCK.UPDATE`) verificando que no posean registros dependientes antes de eliminarse. **[Implementado]**

---

## 5. Información que debería registrarse

- `Marca`: `nombre`, `descripcion`, `activo`. **[Implementado]**
- `Modelo`: `marcaId`, `categoriaBienId`, `nombre`, `codigoFabricante`, `descripcion`, `especificacionesBase` (JSON), `activo`. **[Implementado]**
- `Insumo`: `codigo`, `nombre`, `descripcion`, `categoriaBienId`, `marcaId`, `modeloId`, `unidadMedida`, `tipoInsumo`, `esGenerico`, `tipoImpresion`, `colorToner`, `stockMinimo`, `atributosEspecificos` (JSON), `activo`. **[Implementado]**
- `CompatibilidadModeloInsumo`: `modeloId`, `insumoId`, `observaciones`. **[Implementado]**
- `Auditoria`: registro automático de cada operación de escritura. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

- Creación de `Modelo` desde `MarcaService.crearModelo` (bloqueo `FOR UPDATE` de `Marca` activa + creación de `Modelo` + `Auditoria`). **[Implementado]**
- Creación, edición, activación/desactivación y borrado protegido de `Marca`, `Modelo`, `Insumo` y `CompatibilidadModeloInsumo` junto con su registro en `Auditoria` vía `executeWithTraceability`. **[Implementado]**
