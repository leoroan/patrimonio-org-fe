# Proceso: Alta de Bien

## 1. Objetivo del proceso
Incorporar formalmente un nuevo bien patrimonial individual al inventario, asignándole identificación única, clasificación, marca/modelo normalizados opcionales, referencia opcional de compra, ubicación física inicial y dejando trazabilidad histórica y de auditoría.

---

## 2. Modelos que intervienen y su responsabilidad

| Modelo | Responsabilidad en el proceso | Estado |
| --- | --- | --- |
| `Bien` | Almacena la identidad del bien (`numeroPatrimonio`, `mtEquipo`), clasificación (`categoriaBienId`), ubicación física inicial (`ubicacionId`), `marcaId`/`modeloId` opcionales, `ordenCompraId`/`remitoProveedor` opcionales y estado inicial `DISPONIBLE`. | **Implementado** (modelo y `BienService`) |
| `CategoriaBien` | Valida y provee la clasificación del bien dentro de la empresa (`naturaleza`: `PATRIMONIAL` o `MIXTA`). | **Implementado** (modelo y `CategoriabienService`) |
| `Marca` / `Modelo` | Proveen el catálogo normalizado de fabricante y modelo técnico del equipo cuando aplica. | **Implementado** |
| `OrdenCompra` | Vincula opcionalmente el alta patrimonial con la orden de compra institucional que respalda su adquisición. | **Implementado** |
| `Ubicacion` | Define la ubicación física inicial donde ingresa el bien (ej. depósito o edificio). | **Implementado** (modelo y CRUD) |
| `Remito` / `RemitoDetalle` | Documenta formalmente ingresos por lote mediante operación `ALTA` (`ubicacionNuevaId`, `estadoNuevo: "DISPONIBLE"`, y opcionalmente `ordenCompraId` / `remitoProveedor` en cabecera). | **Definido** / **Implementado** a nivel esquema, sin orquestación automática desde remito |
| `MovimientoBien` | Registra el evento histórico inicial `ALTA` con `ubicacionNuevaId` y `empleadoId` ejecutor cuando el operador tiene empleado vinculado. | **Implementado** en `BienService.create` |
| `Auditoria` | Registra qué usuario creó el bien y ejecutó el alta en el sistema. | **Implementado** vía `executeWithTraceability` en `BienService.create` |
| `LineaMovilBien` / `ComponenteBien` | Extienden el alta cuando el bien es un equipo móvil con línea/chip o un componente vinculado a un bien padre. | **Implementado** a nivel modelo y CRUD independiente |

---

## 3. Secuencia lógica de intervención

1. Validar datos de entrada y resolver coherencia de `marcaId` / `modeloId` en `BienService.create`: si se envía `modeloId` sin `marcaId`, el servicio asigna automáticamente `marcaId = modelo.marcaId`; si ambos se envían y no coinciden, rechaza la operación con `400 BadRequest`. **[Implementado]**
2. Ejecutar dentro de `executeWithTraceability` la creación de `Bien` con estado inicial `DISPONIBLE` (por defecto). **[Implementado]**
3. Registrar automáticamente `MovimientoBien` con `tipoMovimiento = "ALTA"`, `ubicacionNuevaId = bien.ubicacionId` y `empleadoId` resuelto desde el contexto del operador (`resolveMovimientoEmpleadoId`). **[Implementado]**
4. Registrar el evento en `Auditoria` (`accion: "CREATE"`, `valoresNuevos: bien`). **[Implementado]**
5. Si el ingreso requiere respaldo documental multi-ítem, puede vincularse un `Remito` patrimonial (con `ordenCompraId` y `remitoProveedor` opcionales) y sus renglones `RemitoDetalle` (`tipoOperacion = "ALTA"`). **[Implementado]** a nivel documental / **[Pendiente de orquestación automática desde `Remito.confirmar`]**

---

## 4. Validaciones y reglas de negocio aplicables

- **Unicidad de identificación**: `numeroPatrimonio` y `mtEquipo` son obligatorios, únicos y ninguno reemplaza al otro. **[Definido]** + **[Implementado]**
- **Normalización e integridad de Marca y Modelo**:
  - `marcaId` y `modeloId` son opcionales (para bienes genéricos o mobiliario sin modelo catalogado). **[Implementado]**
  - `CHECK chk_bienes_modelo_requiere_marca` (`modelo_id IS NULL OR marca_id IS NOT NULL`), validación `modeloRequiereMarca()` en Sequelize y FK compuesta `fk_bienes_modelo_marca` (`(modelo_id, marca_id) -> modelos(id, marca_id)`) impiden asociar un modelo sin marca o de otra marca. **[Implementado]**
- **Respaldo de adquisición opcional**: `ordenCompraId` (FK hacia `ordenes_compra`) y `remitoProveedor` (`STRING(80)`) permiten trazar el origen de compra sin bloquear altas por donación, transferencia o relevamiento inicial. **[Implementado]**
- **Estado inicial**: Todo bien dado de alta inicia en estado `DISPONIBLE` salvo indicación válida explícita. **[Implementado]**
- **Coherencia en `RemitoDetalle` para `ALTA`**: La restricción `coherenciaPorTipoOperacion()` y `CHECK chk_remito_detalles_coherencia` exigen `ubicacionNuevaId` y prohíben `ubicacionAnteriorId` y `asignacionAnteriorId`. **[Implementado]**

---

## 5. Información que debería registrarse

- En `Bien`: `numeroPatrimonio`, `mtEquipo`, `categoriaBienId`, `ubicacionId`, `descripcion`, y opcionalmente `marcaId`, `modeloId`, `ordenCompraId`, `remitoProveedor`, `numeroSerie`, `atributosEspecificos`, `observaciones`. **[Implementado]**
- En `MovimientoBien`: `bienId`, `tipoMovimiento: "ALTA"`, `ubicacionNuevaId`, `empleadoId`, `fecha`, `descripcion`. **[Implementado]**
- En `Auditoria`: `usuarioId`, `entidadTipo: "Bien"`, `entidadId`, `accion: "CREATE"`, `valoresNuevos`. **[Implementado]**

---

## 6. Operaciones dentro de una misma transacción

En `BienService.create` se ejecutan atómicamente dentro de `executeWithTraceability`:
1. Resolución/verificación de `Modelo` y `marcaId` (si se informó `modeloId`). **[Implementado]**
2. Inserción de `Bien`. **[Implementado]**
3. Inserción de `MovimientoBien` (`ALTA`, cuando hay `empleadoId` operador disponible). **[Implementado]**
4. Inserción de `Auditoria` (`CREATE`). **[Implementado]**
