# Catálogo de Modelos del Dominio

Este documento cataloga los **36 modelos Sequelize** definidos en `src/db/models/`, detallando su representación en el dominio, responsabilidad, información administrada, relaciones, reglas/restricciones, métodos relevantes, límites de responsabilidad y su estado actual en la capa de recursos (`src/resources/`).

> **Convenciones técnicas globales observadas en código**:
> - Todos los modelos usan clases ES6 (`class extends Model`) con `timestamps: true` y `underscored: false`.
> - Ningún modelo nuevo declara `references` ni `indexes` en `super.init()`; todas las claves foráneas, índices, restricciones `CHECK` e índices únicos funcionales están centralizados en `src/db/models/init-models.js` y `src/db/migrations/`.

---

## 1. Diferenciación de entidades similares

Antes de recorrer el catálogo completo, es fundamental delimitar las fronteras entre entidades que suelen confundirse:

| Entidad | Pregunta que responde | Naturaleza | Qué NO es |
| --- | --- | --- | --- |
| **`Auditoria`** | ¿Qué usuario ejecutó qué acción técnica en el sistema y cuándo? | Bitácora técnica transversal de sistema (inmutable). | No es el historial patrimonial de un bien ni el kardex de stock de un insumo. |
| **`MovimientoBien`** | ¿Qué le pasó físicamente o patrimonialmente al bien a lo largo del tiempo? | Línea de tiempo histórica e inmutable del bien (`ALTA`, `ASIGNACION`, `DEVOLUCION`, `TRASLADO`, `CAMBIO_ESTADO`, `BAJA`). | No es un documento administrativo (`Remito`), ni una bitácora de usuario (`Auditoria`), ni registra cantidades fungibles (`MovimientoInsumo`). |
| **`MovimientoInsumo`** | ¿Qué variaciones cuantitativas tuvo el stock de un insumo y por qué motivo? | Kardex histórico e inmutable de movimientos de insumos (`INGRESO`, `ENTREGA`, `TRASLADO`, `DEVOLUCION`, `BAJA`, `AJUSTE_POSITIVO`, `AJUSTE_NEGATIVO`). | No es el saldo actual (`StockInsumo`) ni un comprobante administrativo (`RemitoInsumo`). |
| **`Remito`** | ¿Qué documento administrativo respalda una o más operaciones sobre bienes patrimoniales? | Comprobante/cabecera patrimonial con ciclo de vida (`PENDIENTE`, `CONFIRMADO`, `ANULADO`). | No administra insumos consumibles por cantidad (eso corresponde a `RemitoInsumo`). |
| **`RemitoDetalle`** | ¿Qué operación puntual se documentó sobre cada bien individual dentro de un `Remito`? | Renglón patrimonial con transición anterior/nueva (`asignacionAnteriorId`/`Nueva`, `ubicacionAnteriorId`/`Nueva`, `estadoAnterior`/`Nuevo`). | No es la línea de tiempo continua del bien (`MovimientoBien`) ni maneja cantidades. |
| **`RemitoInsumo`** | ¿Qué comprobante administrativo respalda ingresos, entregas, traslados, devoluciones o bajas de insumos? | Cabecera documental de insumos (`PENDIENTE`, `CONFIRMADO`, `ANULADO`) cuya confirmación impacta atómicamente `StockInsumo` y `MovimientoInsumo`. | No opera sobre unidades serializadas (`Bien`) ni genera registros en `Asignacion`. |
| **`RemitoInsumoDetalle`** | ¿Qué insumo, en qué cantidad y bajo qué operación incluye un `RemitoInsumo`? | Renglón cuantitativo (`cantidad > 0`) con `tipoOperacion`, ubicaciones origen/destino y destinatario XOR en entregas. | No representa el saldo disponible (`StockInsumo`). |
| **`Bien`** | ¿Cuál es el activo fijo individual e irrepetible de la organización? | Unidad patrimonial serializada (`numeroPatrimonio`, `mtEquipo`, `numeroSerie`, `estado`). | No es un artículo consumible administrado por lote o cantidad (`Insumo`). |
| **`Insumo`** | ¿Qué artículo consumible o fungible utiliza la organización? | Ficha de catálogo de consumibles (`codigo`, `tipoInsumo`, `unidadMedida`, `stockMinimo`, atributos de tóner). | No almacena el saldo físico en sí mismo (el saldo por ubicación vive en `StockInsumo`). |
| **`StockInsumo`** | ¿Cuántas unidades disponibles de un `Insumo` hay hoy en una `Ubicacion` determinada? | Saldo físico actual (`cantidad >= 0`) único por `(insumoId, ubicacionId)`. | No es el historial de entradas/salidas (`MovimientoInsumo`) ni puede editarse sin trazabilidad. |
| **`OrdenCompra`** | ¿Qué documento contractual de adquisición respalda el ingreso de bienes o insumos de un `Proveedor`? | Referencia administrativa de compra por `Empresa` y `Proveedor` (`VIGENTE`, `CERRADA`, `ANULADA`). | No reemplaza al `Remito` / `RemitoInsumo` de recepción física en almacén. |
| **`Asignacion`** | ¿Quién tiene o tuvo la responsabilidad patrimonial sobre el bien y en qué período? | Registro de tenencia/responsabilidad vigente o histórica hacia **exactamente un** destinatario (`Empleado`, `Oficina` o `Direccion`). | No es un permiso de uso (`AutorizacionUso`), ni una entrega de consumibles (`RemitoInsumoDetalle`). |
| **`AutorizacionUso`** | ¿Qué empleados están habilitados para usar un bien? | Permiso operativo de uso con vigencia y eventual revocación. | No transfiere responsabilidad patrimonial ni reemplaza a `Asignacion`. |
| **`AdscripcionEmpleado`** | ¿A qué `Direccion` (y `Oficina` opcional) pertenece organizacionalmente un `Empleado`? | Pertenencia institucional vigente (única activa por empleado) e histórica. | No implica responsabilidad sobre el espacio físico ni tenencia de bienes. |
| **`ResponsabilidadOficina`** | ¿Qué empleados son responsables de una `Oficina`? | Vínculo de responsabilidad sobre un espacio físico. | No define la adscripción laboral del empleado ni asigna bienes individuales. |
| **`Ubicacion`** | ¿Dónde está físicamente un bien o un saldo de stock de insumos? | Punto de anclaje físico dentro de un `Edificio` (`EDIFICIO`, `OFICINA`, `DEPOSITO`). Es la **única** referencia de lugar que usan `Bien`, `StockInsumo` y las bitácoras. | No reemplaza los atributos específicos de `Oficina` (interno, dirección) ni de `Deposito` (código). Cada Oficina y cada Deposito tiene una ubicación individual; las ubicaciones históricas compartidas se preservan y se dividen mediante migración forward. |

---

## 2. Subdominio Organización

### 2.1 `Empresa` (`src/db/models/empresa.model.js` → tabla `empresas`)
- **Qué representa**: La organización o ente propietario/administrador del patrimonio.
- **Responsabilidad**: Agrupar direcciones, edificios y categorías de bienes bajo un mismo ámbito institucional.
- **Información que administra**: `nombre` (único), `sigla`, `cuit` (único), `descripcion`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**:
  - `hasMany(Direccion)` (`as: "direcciones"`), `hasMany(Edificio)` (`as: "edificios"`), `hasMany(CategoriaBien)` (`as: "categoriasBien"`), `hasMany(OrdenCompra)` (`as: "ordenesCompra"`): define el marco institucional de estructura orgánica, infraestructura, clasificación de bienes y compras.
- **Reglas y restricciones**: `nombre` obligatorio (2..150, único); `cuit` único validado con regex `^(\d{2}-\d{8}-\d|\d{11})$`.
- **Métodos relevantes**: Getters `nombreCompleto`, `estaEliminada`; instancia `estaActiva()`, `activar()`, `desactivar()`, `alternarEstado()`; estáticos `buscarActivas()`, `buscarPorCUIT()`, `camposEditables`.
- **Qué NO debe resolver**: Gestión de empleados, bienes individuales ni permisos de acceso.
- **Estado en `resources/empresa`**: CRUD con `camposEditables`, `findWithStructure`, verificación de dependencias en borrado (`REPEATABLE_READ` + `LOCK.UPDATE`) y endpoints de creación de hijos (`POST /:id/direcciones`, `edificios`, `categorias-bien`).

### 2.2 `Direccion` (`src/db/models/direccion.model.js` → tabla `direcciones`)
- **Qué representa**: Área, gerencia o unidad organizativa dentro de una `Empresa`, con soporte de jerarquía.
- **Responsabilidad**: Estructurar el organigrama institucional y actuar como posible destinatario de asignaciones de bienes.
- **Información que administra**: `empresaId`, `direccionPadreId` (opcional), `nombre`, `sigla`, `descripcion`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**:
  - `belongsTo(Empresa)` (`as: "empresa"`).
  - Jerarquía recursiva: `belongsTo(Direccion)` (`as: "direccionPadre"`) y `hasMany(Direccion)` (`as: "subdirecciones"`).
  - `hasMany(AdscripcionEmpleado)`, `hasMany(Oficina)`, `hasMany(Asignacion)`.
- **Reglas y restricciones**: Validación `jerarquiaValida()` impide que `direccionPadreId === id`. Índice `idx_direcciones_empresa_nombre`.
- **Métodos relevantes**: `estaActiva()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivas()`, `buscarPorEmpresa()`.
- **Qué NO debe resolver**: Ubicación física de bienes (corresponde a `Ubicacion`) ni adscripción directa sin historial (`AdscripcionEmpleado`).
- **Estado en `resources/direccion`**: CRUD, `findWithStructure`, guard de dependencias y endpoints para crear subdirecciones, oficinas, adscripciones y asignaciones.

### 2.3 `Empleado` (`src/db/models/empleado.model.js` → tabla `empleados`)
- **Qué representa**: Persona física que trabaja en la organización (puede o no tener cuenta de acceso al sistema).
- **Responsabilidad**: Centralizar datos personales/laborales, jerarquía de supervisión y participación como destinatario o actor operativo en el patrimonio.
- **Información que administra**: `superiorId`, `nombre`, `apellido`, `dni` (único), `legajo` (único), `email` (único), `telefono`, `cargo` (catálogo jerárquico cerrado: `Director/a` > `Encargado/a` > `Empleado/a`), `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**:
  - Recursiva: `belongsTo(Empleado, as: "superior")` / `hasMany(Empleado, as: "subordinados")`.
  - `hasOne(Usuario)` (`as: "usuario"`): vincula identidad laboral con cuenta digital (0..1).
  - `hasMany(AdscripcionEmpleado)`, `hasMany(ResponsabilidadOficina)`, `hasMany(Asignacion)`, `hasMany(AutorizacionUso)`.
  - `hasMany(Remito)` como `remitosEmitidos` (`empleadoEmisorId`) y `remitosRecibidos` (`empleadoReceptorId`).
  - `hasMany(MovimientoBien)` (`movimientosRegistrados`), `hasMany(ReparacionBien)` (`reparacionesAsignadas` como `tecnicoId`).
- **Reglas y restricciones**:
  - `cargo` restringido en modelo (`isIn`) y en MySQL (`chk_empleados_cargo_jerarquico`) a `'Director/a'`, `'Encargado/a'`, `'Empleado/a'` (o `NULL`), con normalización automática de variantes históricas.
  - Jerarquía de supervisión (`validarJerarquiaEmpleado`): `jerarquiaValida()` impide `superiorId === id`, previene ciclos multinivel y exige coherencia de rango (`Director/a` puede supervisar `Director/a`, `Encargado/a` y `Empleado/a`; `Encargado/a` solo puede supervisar `Empleado/a`; `Empleado/a` no puede ser superior directo).
  - Unicidad de `dni`, `legajo` y `email`.
- **Métodos relevantes**: `nombreCompleto`, `nivelJerarquico`, `esDirector`, `esEncargado`, `normalizarCargo()`, `obtenerNivelCargo()`, `puedeSupervisarCargo()`, `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `esSuperiorDe(empleadoOrId)`, `tieneUsuario()`, `buscarActivos()`, `buscarPorDireccion()`, `buscarSubordinados()`.
- **Qué NO debe resolver**: Autenticación, contraseñas o roles RBAC (corresponde a `Usuario`).
- **Estado en `resources/empleado`**: CRUD con validación jerárquica, `findWithStructure`, guard de dependencias (10 asociaciones), endpoints para subordinados, adscripciones y responsabilidades.

### 2.4 `AdscripcionEmpleado` (`src/db/models/adscripcion-empleado.model.js` → tabla `adscripciones_empleados`)
- **Qué representa**: Pertenencia organizacional vigente e histórica de un `Empleado` a una `Direccion` (y opcionalmente a una `Oficina` de referencia).
- **Responsabilidad**: Mantener la trazabilidad de dónde trabaja cada empleado sin sobrescribir su historial, e identificar al responsable general de la `Direccion` cuando el empleado adscripto activo posee cargo `Director/a`.
- **Información que administra**: `empleadoId`, `direccionId`, `oficinaId` (opcional), `fechaDesde`, `fechaHasta`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Empleado)`, `belongsTo(Direccion)`, `belongsTo(Oficina)`.
- **Reglas y restricciones**: `fechasCoherentes()` y `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)`. Índice único funcional `uq_adscripciones_empleado_vigente` garantiza **máximo una adscripción vigente** (`fecha_hasta IS NULL`) por empleado. Regla de dominio `asegurarUnicoDirectorVigenteEnDireccion` garantiza **máximo un `Director/a` activo vigente por `Direccion`**.
- **Métodos relevantes**: `estaVigente`, `tieneVigenciaEn(fecha)`, `finalizar(fechaHasta)`, `buscarVigentes()` (incluye `empleado`, `direccion`, `oficina` y soporta filtros `direccionId`, `oficinaId`, `empleadoId`), `buscarPorEmpleado()`, `buscarVigentePorEmpleado()`.
- **Qué NO debe resolver**: Tenencia patrimonial directa sobre bienes individuales (`Asignacion`).
- **Estado en `resources/adscripcionempleado`**: CRUD, `POST /incorporar`, `GET /vigentes`, `GET /empleado/:empleadoId`, `PUT /:id/finalizar`.

### 2.5 `ResponsabilidadOficina` (`src/db/models/responsabilidad-oficina.model.js` → tabla `responsabilidades_oficinas`)
- **Qué representa**: Designación de un `Empleado` como encargado/responsable operativo de una `Oficina` en un período dado.
- **Responsabilidad**: Registrar quién responde localmente por un espacio físico de oficina; cuando una `Oficina` no posee `ResponsabilidadOficina` vigente propia, hereda como responsable general al `Director/a` vigente de su `Direccion`.
- **Información que administra**: `empleadoId`, `oficinaId`, `cargoResponsabilidad` (`Encargado/a` o `Director/a`), `fechaDesde`, `fechaHasta`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Empleado)`, `belongsTo(Oficina)`.
- **Reglas y restricciones**: `fechasCoherentes()`, `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)` y `CHECK chk_responsabilidades_oficinas_cargo_jerarquico` (`'Encargado/a'`, `'Director/a'`). Al designar un empleado con cargo `Empleado/a` como responsable vigente de una oficina, el servicio sincroniza automáticamente su cargo jerárquico a `Encargado/a`.
- **Métodos relevantes**: `estaVigente`, `tieneVigenciaEn(fecha)`, `finalizar()`, `normalizarCargoResponsabilidad()`, `buscarVigentes()`, `buscarPorOficina()`, `buscarPorEmpleado()`, `buscarVigentesPorOficina()`, `buscarVigentesPorEmpleado()`.
- **Qué NO debe resolver**: Asignación de bienes individuales (`Asignacion`).
- **Estado en `resources/responsabilidadoficina`**: CRUD, `GET /vigentes`, `GET /oficina/:oficinaId`, `GET /empleado/:empleadoId`, `PUT /:id/finalizar`.

---

## 3. Subdominio Infraestructura

### 3.1 `Edificio` (`src/db/models/edificio.model.js` → tabla `edificios`)
- **Qué representa**: Inmueble o sede física perteneciente a una `Empresa`.
- **Responsabilidad**: Agrupar ubicaciones, oficinas y depósitos bajo una dirección física común.
- **Información que administra**: `empresaId`, `nombre`, `codigo`, `domicilio`, `localidad`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Empresa)`, `hasMany(Ubicacion)`, `hasMany(Oficina)`, `hasMany(Deposito)`.
- **Reglas y restricciones**: `nombre` y `domicilio` obligatorios.
- **Métodos relevantes**: `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivos()`, `buscarPorEmpresa()`.
- **Qué NO debe resolver**: Control de stock ni ubicación directa de bienes sin pasar por `Ubicacion`.
- **Estado en `resources/edificio`**: CRUD, `findWithStructure`, guard de dependencias y endpoints para crear ubicaciones, oficinas y depósitos.

### 3.2 `Ubicacion` (`src/db/models/ubicacion.model.js` → tabla `ubicaciones`)
- **Qué representa**: Representación física unificada (`EDIFICIO`, `OFICINA`, `DEPOSITO`) dentro de un `Edificio`.
- **Responsabilidad**: Servir como referencia única de localización física para `Bien`, `StockInsumo`, `RemitoDetalle`, `MovimientoBien`, `RemitoInsumoDetalle` y `MovimientoInsumo`.
- **Información que administra**: `edificioId`, `tipo` (`ENUM`), `nombre`, `piso`, `sector`, `descripcion`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Edificio)`, `hasOne(Oficina)` y `hasOne(Deposito)` (cardinalidad 1:1 restaurada por índices únicos), `hasMany(Bien)`, `hasMany(StockInsumo, as: "stocksInsumos")`, `hasMany(RemitoDetalle)` (origen y destino), `hasMany(MovimientoBien)` (salida y entrada), `hasMany(RemitoInsumoDetalle)` (origen y destino), `hasMany(MovimientoInsumo)` (salida y entrada).
- **Reglas y restricciones**:
  - Índice único compuesto `uq_ubicaciones_id_edificio_tipo` sobre `(id, edificio_id, tipo)` para soportar FKs compuestas desde `oficinas` y `depositos`.
  - La migración forward posterior restaura `UNIQUE(ubicacion_id)` en `oficinas` y `depositos`; divide las referencias compartidas y preserva las ubicaciones históricas sin crear movimientos físicos.
  - El tipo `EDIFICIO` no tiene especialización: representa espacios generales del inmueble (hall, pasillo, sector común).
- **Métodos relevantes**: `esEdificio()`, `esOficina()`, `esDeposito()`, `estaActiva()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarPorEdificio()`, `buscarPorTipo()`.
- **Qué NO debe resolver**: Reglas organizacionales de `Oficina` (dirección/internos) o gestión de `Deposito`.
- **Estado en `resources/ubicacion`**: CRUD, `findWithStructure`, guard de dependencias (12 asociaciones patrimoniales y de insumos) y endpoints para crear oficinas, depósitos y bienes.

### 3.3 `Oficina` (`src/db/models/oficina.model.js` → tabla `oficinas`)
- **Qué representa**: Espacio físico de trabajo asignado a una `Direccion` dentro de un `Edificio`.
- **Responsabilidad**: Vincular estructura orgánica (`Direccion`) con espacio físico (`Ubicacion` tipo `OFICINA`), y actuar como destinatario posible de `Asignacion`.
- **Información que administra**: `edificioId`, `direccionId`, `ubicacionId` (único), `tipoUbicacion` (fijo `"OFICINA"`), `nombre`, `numero`, `piso`, `internoTelefonico`, `activo`, `deletedAt` (`paranoid: true`). *(`piso` se sincroniza con `Ubicacion.piso` al crear).*
- **Relaciones**: `belongsTo(Edificio)`, `belongsTo(Direccion)`, `belongsTo(Ubicacion)`, `hasMany(AdscripcionEmpleado)`, `hasMany(ResponsabilidadOficina)`, `hasMany(Asignacion)`.
- **Reglas y restricciones**:
  - `CHECK (tipo_ubicacion = 'OFICINA')` y FK compuesta `(ubicacion_id, edificio_id, tipo_ubicacion) -> ubicaciones(id, edificio_id, tipo)`.
  - Hooks `beforeValidate` (default `"OFICINA"`) y `beforeSave` (verifica tipo, edificio y unicidad también contra filas soft-deleted).
  - El `POST /api/oficina/nuevo` crea una `Ubicacion` individual si omite `ubicacionId`; si lo informa, valida que esté libre, activa, sea `OFICINA` y pertenezca al mismo edificio.
- **Métodos relevantes**: `estaBajoResponsabilidadDe(empleadoId)`, `buscarPorDireccion()`, `buscarPorEdificio()`, `buscarActivos()`.
- **Qué NO debe resolver**: Almacenar bienes directamente (los bienes apuntan a `Ubicacion`).
 - **Estado en `resources/oficina`**: CRUD, `findWithStructure`, guard de dependencias y endpoints para adscripciones, responsabilidades y asignaciones. `POST /:id/traspaso-responsable` (`traspasoResponsable`): finaliza la `ResponsabilidadOficina` vigente, crea la nueva y, opcionalmente, genera y confirma un `Remito` con un `RemitoDetalle` `TRASPASO_RESPONSABILIDAD` por cada asignación vigente de la oficina (sin cerrarlas ni mover bienes), congelando `snapshotDocumental`. `POST /api/oficina/nuevo` crea una ubicación individual en la misma transacción cuando no recibe `ubicacionId`.

### 3.4 `Deposito` (`src/db/models/deposito.model.js` → tabla `depositos`)
- **Qué representa**: Espacio físico destinado al resguardo o acopio de bienes dentro de un `Edificio`.
- **Responsabilidad**: Especializar una `Ubicacion` de tipo `DEPOSITO`.
- **Información que administra**: `edificioId`, `ubicacionId` (único), `tipoUbicacion` (fijo `"DEPOSITO"`), `nombre`, `codigo`, `descripcion`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Edificio)`, `belongsTo(Ubicacion)`.
- **Reglas y restricciones**: `CHECK (tipo_ubicacion = 'DEPOSITO')`, FK compuesta `(ubicacion_id, edificio_id, tipo_ubicacion) -> ubicaciones(id, edificio_id, tipo)` y hooks `beforeValidate`/`beforeSave` que validan tipo, edificio y unicidad incluso ante depósitos eliminados lógicamente.
- `POST /api/deposito/nuevo` crea una `Ubicacion` individual tipo `DEPOSITO` con el nombre del depósito cuando no recibe `ubicacionId`; las altas anidadas siguen la misma regla. Si se informa, el ID debe pertenecer al mismo edificio, estar activo y no estar asociado a otro depósito.
- **Métodos relevantes**: `tieneBienes()` (consulta `Bien.count` por `ubicacionId`), `buscarPorEdificio()`, `buscarActivos()`.
  - `tieneBienes()` y `DepositoDAO.contarDependencias()` cuentan por `ubicacionId`; al restaurarse el 1:1 cada ubicación identifica un único depósito.
- **Qué NO debe resolver**: Asignaciones patrimoniales directas (un depósito no es destinatario de `Asignacion`, sino una `Ubicacion` física).
- **Estado en `resources/deposito`**: CRUD, `GET /activos`, `GET /:id/dependencias` (consulta `Bien` por `ubicacionId`), `activar`/`desactivar`/`restaurar`.

---

## 4. Subdominio Inventario y Extensiones

### 4.1 `CategoriaBien` (`src/db/models/categoria-bien.model.js` → tabla `categorias_bienes`)
- **Qué representa**: Clasificación jerárquica de los bienes e insumos de una `Empresa` (categoría general y subcategoría/tipo).
- **Responsabilidad**: Organizar el catálogo de categorías distinguiendo su `naturaleza` (`PATRIMONIAL`, `CONSUMIBLE`, `MIXTA`).
- **Información que administra**: `empresaId`, `categoriaPadreId`, `nombre`, `codigo`, `descripcion`, `naturaleza` (`ENUM('PATRIMONIAL', 'CONSUMIBLE', 'MIXTA')`, default `'PATRIMONIAL'`), `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Empresa)`, `belongsTo(CategoriaBien, as: "categoriaPadre")`, `hasMany(CategoriaBien, as: "subcategorias")`, `hasMany(Bien)`, `hasMany(Modelo)`, `hasMany(Insumo)`.
- **Reglas y restricciones**: `jerarquiaValida()` impide `categoriaPadreId === id`. `naturaleza` obligatoria dentro del dominio permitido.
- **Métodos relevantes**: Getters `esCategoriaGeneral`, `esTipoBien`, `esPatrimonial`, `esConsumible`, `esMixta`; `buscarActivasPorEmpresa()`, `buscarCategoriasGenerales()`, `buscarTiposPorCategoria()`.
- **Qué NO debe resolver**: Atributos técnicos individuales de cada bien o insumo.
- **Estado en `resources/categoriabien`**: CRUD con trazabilidad `Auditoria`, `GET /naturaleza/:naturaleza`, `findWithStructure` (`subcategorias`, `bienes`, `modelos`, `insumos`), guard de dependencias (4 asociaciones) y endpoints para crear subcategorías y bienes.

### 4.2 `Bien` (`src/db/models/bien.model.js` → tabla `bienes`)
- **Qué representa**: Unidad patrimonial inventariable serializada (ej. notebook, impresora, monitor, escritorio, vehículo).
- **Responsabilidad**: Mantener la identidad patrimonial única, clasificación, marca/modelo normalizados, referencia opcional de compra, ubicación física actual y estado operativo.
- **Información que administra**: `numeroPatrimonio` (único), `mtEquipo` (único), `categoriaBienId`, `ubicacionId`, `descripcion`, `marcaId` (opcional), `modeloId` (opcional), `ordenCompraId` (opcional), `remitoProveedor` (opcional), `numeroSerie`, `estado` (`DISPONIBLE`, `ASIGNADO`, `EN_REPARACION`, `BAJA`), `atributosEspecificos` (`JSON` objeto plano), `observaciones`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(CategoriaBien)`, `belongsTo(Ubicacion)`, `belongsTo(Marca)`, `belongsTo(Modelo)`, `belongsTo(OrdenCompra)`, `hasMany(Asignacion)`, `hasMany(AutorizacionUso)`, `hasMany(RemitoDetalle)`, `hasMany(MovimientoBien)`, `hasMany(ComponenteBien)` (como `componentesAsociados` y `vinculosComoComponente`), `hasMany(ReparacionBien)`, `hasMany(LineaMovilBien)`.
- **Reglas y restricciones**:
  - `numeroPatrimonio` y `mtEquipo` obligatorios y únicos.
  - Integridad marca/modelo: `CHECK chk_bienes_modelo_requiere_marca` (`modelo_id IS NULL OR marca_id IS NOT NULL`), validación `modeloRequiereMarca()` en Sequelize y clave foránea compuesta `(modelo_id, marca_id) -> modelos(id, marca_id)` (`RESTRICT_CHECK`).
  - En `BienService.create` y `update`, si se envía `modeloId` sin `marcaId`, se resuelve automáticamente `marcaId = modelo.marcaId`; si ambos están presentes y no coinciden, se rechaza con `400 BadRequest`.
  - `cambiarEstado()` valida matriz de transiciones (`BAJA` es estado terminal).
  - No se puede cambiar el estado de un bien desde `ASIGNADO` hacia cualquier otro estado mientras exista una `Asignacion` vigente para ese bien. Debe devolverse primero (`AsignacionService.finalizar`).
- **Métodos relevantes**: `identificacionCompleta`, `estaDisponible`, `estaAsignado`, `estaEnReparacion`, `estaDeBaja`, `puedeSerAsignado()`, `puedeSerUtilizadoPor(empleadoId)`, `cambiarEstado()`, `darDeBaja()`, `marcarDisponible()`, `marcarAsignado()`, `marcarEnReparacion()`, `buscarPorCodigo()`, `buscarDisponibles()`.
- **Qué NO debe resolver**: Historial de asignaciones (`Asignacion`), historial de movimientos (`MovimientoBien`), documentación (`Remito`) ni detalle de reparaciones (`ReparacionBien`).
- **Estado en `resources/bien`**: CRUD con `executeWithTraceability` (generando `MovimientoBien` en alta/traslado/cambio de estado y `Auditoria`), bloqueo de borrado físico `force`, `findWithStructure`, guard de dependencias (8 asociaciones), `GET /:id/insumos-compatibles` (devuelve insumos compatibles del `modeloId` del equipo junto con sus saldos de stock por ubicación), `PUT /:id/estado`, `PUT /:id/baja`.

### 4.3 `Asignacion` (`src/db/models/asignacion.model.js` → tabla `asignaciones`)
- **Qué representa**: Período de responsabilidad patrimonial de un `Bien` bajo un destinatario.
- **Responsabilidad**: Registrar quién responde por el bien y cuándo comenzó/terminó esa responsabilidad. Sincroniza `Bien.estado` (`DISPONIBLE` ↔ `ASIGNADO`) y `Bien.ubicacionId`. Resolución de la ubicación destino en `AsignacionService.create`: `ubicacionNuevaId`/`ubicacionId` explícito si se envía; si no, `Oficina.ubicacionId` (destinatario oficina) o la oficina de la adscripción vigente (destinatario empleado); para `Direccion` la ubicación explícita es obligatoria. En `finalizar` (devolución) el bien pasa a `DISPONIBLE` y solo cambia de ubicación si se indica una explícita.
- **Información que administra**: `bienId`, `empleadoId`, `oficinaId`, `direccionId`, `fechaDesde`, `fechaHasta`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien)`, `belongsTo(Empleado)`, `belongsTo(Oficina)`, `belongsTo(Direccion)`, `hasMany(RemitoDetalle)` (`remitoDetallesAnteriores`, `remitoDetallesNuevos`).
- **Reglas y restricciones**:
  - `exactamenteUnDestinatario()` y `CHECK (((empleado_id IS NOT NULL) + (oficina_id IS NOT NULL) + (direccion_id IS NOT NULL)) = 1)`.
  - `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)`.
  - Índice único funcional `uq_asignaciones_bien_vigente`: **máximo una asignación vigente** (`fecha_hasta IS NULL`) por `bienId`.
- **Métodos relevantes**: `estaVigente`, `tipoDestinatario`, `destinatarioId`, `perteneceAEmpleado()`, `perteneceAOficina()`, `perteneceADireccion()`, `finalizar()`, `buscarVigentePorBien()`.
- **Qué NO debe resolver**: Permisos operativos de uso múltiple (`AutorizacionUso`) ni emisión de comprobantes (`Remito`).
- **Estado en `resources/asignacion`**: CRUD, guard de dependencias (`remitoDetalles`), `GET /vigentes`, `GET /bien/:bienId`, `GET /empleado/:empleadoId`, `PUT /:id/finalizar`. **Sincroniza `Bien.estado` y `ubicacionId`, valida disponibilidad (`puedeSerAsignado()`), impide reasignación directa (`400` si existe asignación vigente), crea `MovimientoBien` (`ASIGNACION`/`DEVOLUCION`) y registra `Auditoria` sobre `Asignacion` y `Bien`. Todo dentro de una misma transacción. Al finalizar (`PUT /:id/finalizar`) se puede enviar `observaciones` en el cuerpo; se graba con prefijo de origen (`[EMPLEADO]`, `[OFICINA]` o `[DIRECCION]`) según el destinatario de la asignación.**

### 4.4 `AutorizacionUso` (`src/db/models/autorizacion-uso.model.js` → tabla `autorizaciones_uso`)
- **Qué representa**: Habilitación explícita para que un `Empleado` utilice un `Bien`.
- **Responsabilidad**: Controlar quién está autorizado a operar un bien, con vigencia temporal y posibilidad de revocación.
- **Información que administra**: `bienId`, `empleadoId`, `fechaDesde`, `fechaHasta`, `activa`, `motivoRevocacion`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien)`, `belongsTo(Empleado)`.
- **Reglas y restricciones**: `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)`.
- **Métodos relevantes**: `estaVigente()`, `estaActiva()`, `activar()`, `desactivar()`, `revocar(motivo, fecha)`, `buscarVigentesPorBien()`, `buscarVigentesPorEmpleado()`, `empleadoEstaAutorizado(bienId, empleadoId)`.
- **Qué NO debe resolver**: Responsabilidad patrimonial (`Asignacion`).
- **Estado en `resources/autorizacionuso`**: CRUD, `GET /activas`, `GET /:id/estructura`, `PUT /:id/activar`, `PUT /:id/desactivar`.

### 4.5 `Remito` (`src/db/models/remito.model.js` → tabla `remitos`)
- **Qué representa**: Documento administrativo formal que agrupa una o más operaciones sobre bienes patrimoniales individuales.
- **Responsabilidad**: Respaldar documentalmente entregas, devoluciones, traslados, altas o bajas patrimoniales, gestionando su estado (`PENDIENTE`, `CONFIRMADO`, `ANULADO`) y vinculando opcionalmente la orden de compra y remito externo del proveedor.
- **Información que administra**: `numero` (único), `fecha`, `estado`, `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId` (opcional), `remitoProveedor` (opcional), `motivoAnulacion`, `observaciones`, `snapshotDocumental` (`JSON` nullable, agregado en `20261212000001`; getter que parsea strings). Sin `paranoid`.
- **Relaciones**: `belongsTo(Empleado, as: "empleadoEmisor")`, `belongsTo(Empleado, as: "empleadoReceptor")`, `belongsTo(OrdenCompra, as: "ordenCompra")`, `hasMany(RemitoDetalle, as: "detalles")`, `hasMany(MovimientoBien, as: "movimientos")`.
- **Reglas y restricciones**: `CHECK` y validación `motivoRequeridoSiAnulado()`. `validarParaConfirmacion({ permitirSinDetalles })` exige `estado === "PENDIENTE"` y al menos un `RemitoDetalle` salvo `permitirSinDetalles: true` (usado en traspasos de oficinas sin bienes). `confirmar({ snapshotDocumental, permitirSinDetalles })` congela la representación documental al confirmar. `anular()` solo permite anular remitos en estado `PENDIENTE`. El servicio impide enviar `snapshotDocumental` desde la API.
- **Métodos relevantes**: `estaPendiente`, `estaConfirmado`, `estaAnulado`, `puedeAnularse`, `validarParaConfirmacion()`, `confirmar()`, `anular(motivo)`, `buscarPendientes()`, `buscarPorNumero()`, `buscarPorBien()`.
- **Qué NO debe resolver**: Administración de insumos fungibles por cantidad (corresponde a `RemitoInsumo`).
- **Estado en `resources/remito`**: CRUD con `executeWithTraceability` (bloquea `update` y `delete` si no está `PENDIENTE` / si está `CONFIRMADO`), `findWithDetails` incluyendo `ordenCompra`, `PUT /:id/confirmar` (`accion: "CONFIRMAR"`, genera `snapshotDocumental` con `remito-snapshot.helper.js`), `PUT /:id/anular` (`accion: "ANULAR"`), `GET /pendientes`, `GET /estado/:estado`, `GET /numero/:numero`, `GET /:id/detalle`, `GET /:id/dependencias`.

### 4.6 `RemitoDetalle` (`src/db/models/remito-detalle.model.js` → tabla `remito_detalles`)
- **Qué representa**: Línea individual de operación sobre un `Bien` dentro de un `Remito`.
- **Responsabilidad**: Documentar qué tipo de operación (`ALTA`, `ASIGNACION`, `DEVOLUCION`, `TRASLADO`, `CAMBIO_ESTADO`, `BAJA`, `TRASPASO_RESPONSABILIDAD`) se realiza sobre el bien y qué estado/ubicación/asignación tenía antes y después.
- **Información que administra**: `remitoId`, `bienId`, `tipoOperacion`, `asignacionAnteriorId`, `asignacionNuevaId`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `estadoAnterior`, `estadoNuevo`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Remito)`, `belongsTo(Bien)`, `belongsTo(Asignacion)` (anterior y nueva), `belongsTo(Ubicacion)` (anterior y nueva), `hasMany(MovimientoBien)`.
- **Reglas y restricciones**: Validación `coherenciaPorTipoOperacion()` y `CHECK chk_remito_detalles_coherencia` en BD que exigen o prohíben campos según el `tipoOperacion` (y prohíben `asignacionAnteriorId === asignacionNuevaId`).
- **Métodos relevantes**: `esAlta()`, `esAsignacion()`, `esDevolucion()`, `esTraslado()`, `esCambioEstado()`, `esBaja()`, `esTraspasoResponsabilidad()`, `obtenerResumenOperacion()`, `buscarPorRemito()`, `buscarPorBien()`.
  - `TRASPASO_RESPONSABILIDAD` no exige cambios de estado ni de ubicación en `coherenciaPorTipoOperacion()`.
- **Qué NO debe resolver**: Reemplazar la línea de tiempo continua del bien (`MovimientoBien`).
- **Estado en `resources/remitodetalle`**: CRUD, guard de dependencias (`movimientos`), `GET /remito/:remitoId`, `GET /bien/:bienId`.

### 4.7 `MovimientoBien` (`src/db/models/movimiento-bien.model.js` → tabla `movimientos_bienes`)
- **Qué representa**: Evento histórico cronológico e inmutable ocurrido sobre un `Bien`.
- **Responsabilidad**: Conservar la trazabilidad completa del ciclo de vida del bien (con o sin `Remito` asociado).
- **Información que administra**: `bienId`, `remitoId` (opcional), `remitoDetalleId` (opcional), `empleadoId` (ejecutor), `tipoMovimiento` (`TIPOS_OPERACION_PATRIMONIAL`), `ubicacionAnteriorId`, `ubicacionNuevaId`, `fecha`, `descripcion`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien)`, `belongsTo(Remito)`, `belongsTo(RemitoDetalle)`, `belongsTo(Empleado)`, `belongsTo(Ubicacion)` (anterior y nueva).
- **Reglas y restricciones**: Hooks `beforeUpdate` y `beforeDestroy` lanzan error garantizando **inmutabilidad absoluta** en Sequelize.
- **Métodos relevantes**: `esAlta()`, `esAsignacion()`, `esDevolucion()`, `esTraslado()`, `esCambioEstado()`, `esBaja()`, `esTraspasoResponsabilidad()`, `obtenerResumen()`, `buscarHistorialPorBien()`, `buscarPorRemito()`, `buscarPorPeriodo()`.
- **Qué NO debe resolver**: Ser editado o eliminado para corregir errores, ni reemplazar la auditoría técnica de usuarios (`Auditoria`).
- **Estado en `resources/movimientobien`**: Solo lectura + creación (`GET`, `POST /nuevo`); `update`, `delete` y `restore` bloqueados en el servicio. Se genera automáticamente desde `BienService` (alta, traslado, cambio de estado, baja), `AsignacionService` (`ASIGNACION` / `DEVOLUCION`). El traspaso de responsabilidad de oficina genera `RemitoDetalle` pero **no** `MovimientoBien`.

### 4.8 `ComponenteBien` (`src/db/models/componente-bien.model.js` → tabla `componentes_bienes`)
- **Qué representa**: Vínculo de composición entre un bien principal (`bienPadreId`) y otro bien inventariado que actúa como componente (`bienComponenteId`, ej. monitor asociado a una PC).
- **Responsabilidad**: Registrar qué bienes integran o acompañan a otro bien principal y durante qué período.
- **Información que administra**: `bienPadreId`, `bienComponenteId`, `tipoRelacion`, `fechaDesde`, `fechaHasta`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien, as: "bienPadre")`, `belongsTo(Bien, as: "bienComponente")`.
- **Reglas y restricciones**: `CHECK (bien_padre_id <> bien_componente_id)`, `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)` y índice único funcional `uq_componentes_bienes_componente_vigente` (un bien componente solo puede estar instalado en **un** bien padre a la vez).
- **Métodos relevantes**: `estaVigente`, `desinstalar()`, `desvincular()`, `buscarVigentesPorPadre()`.
- **Qué NO debe resolver**: Inventariar accesorios sin entidad propia o reemplazar la asignación patrimonial del bien componente.
- **Estado en `resources/componentebien`**: CRUD, `GET /vigentes`, `GET /bien-padre/:bienPadreId`, `GET /bien-componente/:bienComponenteId`, `PUT /:id/desinstalar`.

### 4.9 `ReparacionBien` (`src/db/models/reparacion-bien.model.js` → tabla `reparaciones_bienes`)
- **Qué representa**: Intervención técnica o mantenimiento sobre un `Bien`.
- **Responsabilidad**: Registrar el motivo de ingreso, diagnóstico, técnico interno y/o proveedor externo (catalogado o texto libre), costo, fechas y estado (`PENDIENTE`, `EN_CURSO`, `FINALIZADA`, `CANCELADA`).
- **Información que administra**: `bienId`, `tecnicoId` (`Empleado` opcional), `proveedorId` (`Proveedor` catalogado opcional), `proveedor` (texto libre opcional para talleres ocasionales), `fechaIngreso`, `fechaFinalizacion`, `motivo`, `diagnostico`, `trabajoRealizado`, `costo`, `estado`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien)`, `belongsTo(Empleado, as: "tecnico")`, `belongsTo(Proveedor, as: "proveedorRegistrado")`. *(El alias `proveedorRegistrado` evita colisionar con el atributo escalar `proveedor`).*
- **Reglas y restricciones**: `CHECK (fecha_finalizacion IS NULL OR fecha_finalizacion >= fecha_ingreso)`, `CHECK (costo IS NULL OR costo >= 0)`.
- **Métodos relevantes**: `estaAbierta`, `estaFinalizada`, `estaCancelada`, `iniciar()`, `finalizar()`, `cancelar()`, `buscarAbiertas()`, `buscarHistorialPorBien()`.
- **Qué NO debe resolver**: Cambiar por sí sola `Bien.estado` fuera de una operación coordinada, ni confundirse con `Asignacion` o `MovimientoBien`.
- **Estado en `resources/reparacionbien`**: CRUD con `executeWithTraceability`, `findWithDetails` incluyendo `bien`, `tecnico` y `proveedorRegistrado`, `GET /abiertas`, `GET /estado/:estado`, `GET /bien/:bienId`, `PUT /:id/iniciar`, `PUT /:id/finalizar`, `PUT /:id/cancelar`.

### 4.10 `LineaMovilBien` (`src/db/models/linea-movil-bien.model.js` → tabla `lineas_moviles_bienes`)
- **Qué representa**: Extensión específica para bienes móviles (celulares, tablets, módems) que requieren asociar chip y/o línea telefónica.
- **Responsabilidad**: Administrar `numeroChip`, `numeroLinea`, `operadora` y vigencia sobre un `Bien`.
- **Información que administra**: `bienId`, `numeroChip`, `numeroLinea`, `operadora`, `fechaDesde`, `fechaHasta`, `activa`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Bien)`.
- **Reglas y restricciones**: `CHECK ((numero_chip IS NOT NULL) OR (numero_linea IS NOT NULL))`, `CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde)`.
- **Métodos relevantes**: `estaVigente()`, `estaActiva()`, `activar()`, `desactivar()`, `finalizar()`, `buscarVigentePorBien()`, `buscarPorNumeroLinea()`, `buscarPorNumeroChip()`.
- **Qué NO debe resolver**: Datos generales del equipo ni asignaciones de usuario.
- **Estado en `resources/lineamovilbien`**: CRUD, `GET /activas`, `PUT /:id/activar`, `PUT /:id/desactivar`.

---

## 5. Subdominio Catálogo Técnico, Compras e Insumos

### 5.1 `Marca` (`src/db/models/marca.model.js` → tabla `marcas`)
- **Qué representa**: Fabricante o marca comercial normalizada aplicable tanto a bienes patrimoniales como a insumos.
- **Responsabilidad**: Evitar duplicaciones de texto libre en marcas y agrupar los modelos técnicos de cada fabricante.
- **Información que administra**: `nombre` (único), `descripcion`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `hasMany(Modelo, as: "modelos")`, `hasMany(Bien, as: "bienes")`, `hasMany(Insumo, as: "insumos")`.
- **Reglas y restricciones**: `nombre` obligatorio (1..100, único). Las relaciones hacia `Modelo`, `Bien` e `Insumo` usan `ON DELETE RESTRICT ON UPDATE RESTRICT` (`RESTRICT_CHECK`) por participar en claves foráneas compuestas.
- **Métodos relevantes**: Getter `estaEliminada`; `estaActiva()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivas()`, `buscarPorNombre()`.
- **Qué NO debe resolver**: Especificaciones técnicas particulares de un equipo o consumible (corresponden a `Modelo` e `Insumo`).
- **Estado en `resources/marca`**: CRUD con `executeWithTraceability`, bloqueo de `force`, `eliminarSiSinDependencias`, `GET /activas`, `GET /:id/estructura`, `GET /:id/dependencias`, `POST /:id/modelos`, `PUT /:id/activar`, `PUT /:id/desactivar`, `PUT /:id/alternar-estado`, `PUT /restaurar/:id`.

### 5.2 `Modelo` (`src/db/models/modelo.model.js` → tabla `modelos`)
- **Qué representa**: Modelo técnico específico de un fabricante dentro de una categoría (`CategoriaBien`), por ejemplo un modelo de impresora láser, notebook o monitor.
- **Responsabilidad**: Estandarizar características técnicas base (`especificacionesBase`) y servir como pivote para las compatibilidades de insumos (`CompatibilidadModeloInsumo`).
- **Información que administra**: `marcaId`, `categoriaBienId`, `nombre`, `codigoFabricante`, `descripcion`, `especificacionesBase` (`JSON` objeto plano), `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Marca)`, `belongsTo(CategoriaBien)`, `hasMany(Bien)`, `hasMany(Insumo)`, `belongsToMany(Insumo, through: CompatibilidadModeloInsumo, as: "insumosCompatibles")`, `hasMany(CompatibilidadModeloInsumo, as: "compatibilidadesInsumos")`.
- **Reglas y restricciones**:
  - Unicidad `uq_modelos_marca_nombre` sobre `(marca_id, nombre)`.
  - Índice único compuesto `uq_modelos_id_marca` sobre `(id, marca_id)` exigido por MySQL 8.0 InnoDB para soportar las FKs compuestas desde `bienes` e `insumos`.
  - `especificacionesBase` valida objeto JSON plano.
- **Métodos relevantes**: Getters `identificacionCompleta`, `estaEliminado`; `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivos()`, `buscarPorMarca()`, `buscarPorCategoria()`.
- **Qué NO debe resolver**: Número de serie o estado individual de cada equipo físico (`Bien`).
- **Estado en `resources/modelo`**: CRUD con `executeWithTraceability`, bloqueo de `force`, `eliminarSiSinDependencias`, `GET /activos`, `GET /marca/:marcaId`, `GET /categoria/:categoriaBienId`, `GET /:id/insumos-compatibles` (incluye marca y stock por ubicación), `GET /:id/estructura`, `GET /:id/dependencias`, `activar`/`desactivar`/`alternar-estado`/`restaurar`.

### 5.3 `Proveedor` (`src/db/models/proveedor.model.js` → tabla `proveedores`)
- **Qué representa**: Persona jurídica o comercial que abastece bienes/insumos mediante órdenes de compra o presta servicios de reparación.
- **Responsabilidad**: Centralizar datos fiscales y de contacto comercial de proveedores.
- **Información que administra**: `razonSocial`, `nombreFantasia`, `cuit` (único opcional), `email`, `telefono`, `domicilio`, `contacto`, `observaciones`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `hasMany(OrdenCompra, as: "ordenesCompra")`, `hasMany(ReparacionBien, as: "reparacionesBienes")`.
- **Reglas y restricciones**: `razonSocial` obligatoria (2..150); `cuit` único validado con regex `^(\d{2}-\d{8}-\d|\d{11})$`; `email` con validación de formato.
- **Métodos relevantes**: Getters `nombreVisible`, `estaEliminado`; `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivos()`, `buscarPorCUIT()`.
- **Qué NO debe resolver**: Ejecución contractual de cada compra (`OrdenCompra`) ni recepción de mercadería (`Remito` / `RemitoInsumo`).
- **Estado en `resources/proveedor`**: CRUD con `executeWithTraceability`, bloqueo de `force`, `eliminarSiSinDependencias`, `GET /activos`, `GET /cuit/:cuit`, `GET /:id/estructura`, `GET /:id/dependencias`, `activar`/`desactivar`/`alternar-estado`/`restaurar`.

### 5.4 `OrdenCompra` (`src/db/models/orden-compra.model.js` → tabla `ordenes_compra`)
- **Qué representa**: Orden de compra institucional emitida por una `Empresa` a favor de un `Proveedor`.
- **Responsabilidad**: Respaldar administrativamente adquisiciones de bienes patrimoniales e insumos, controlando su vigencia (`VIGENTE`, `CERRADA`, `ANULADA`).
- **Información que administra**: `empresaId`, `proveedorId`, `numero`, `fecha`, `expediente`, `descripcion`, `estado` (`VIGENTE`, `CERRADA`, `ANULADA`), `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Empresa)`, `belongsTo(Proveedor)`, `hasMany(Bien)`, `hasMany(Remito)`, `hasMany(RemitoInsumo)`, `hasMany(MovimientoInsumo)`.
- **Reglas y restricciones**: Unicidad compuesta `uq_ordenes_compra_empresa_numero` sobre `(empresa_id, numero)`. Matriz de transiciones: solo `VIGENTE` puede pasar a `CERRADA` o `ANULADA` (estados terminales). Edición permitida únicamente en estado `VIGENTE`.
- **Métodos relevantes**: Getters `estaVigente`, `estaCerrada`, `estaAnulada`; `cambiarEstado()`, `cerrar()`, `anular(observaciones)`, `buscarVigentes()`, `buscarPorEstado()`, `buscarPorProveedor()`, `buscarPorNumero()`.
- **Qué NO debe resolver**: Ingreso físico de stock al almacén (eso ocurre al confirmar un `RemitoInsumo` o dar de alta un `Bien`).
- **Estado en `resources/ordencompra`**: CRUD con `executeWithTraceability`, `eliminarSiSinDependencias` (verifica `bienes`, `remitos`, `remitosInsumos`, `movimientosInsumos`), `GET /empresa/:empresaId`, `GET /proveedor/:proveedorId`, `GET /estado/:estado`, `GET /:id/estructura`, `GET /:id/dependencias`, `PUT /:id/cerrar`, `PUT /:id/anular`.

### 5.5 `Insumo` (`src/db/models/insumo.model.js` → tabla `insumos`)
- **Qué representa**: Artículo consumible o fungible catalogado (tóner/cartucho, librería, merchandising, accesorio consumible o insumo general).
- **Responsabilidad**: Definir la ficha maestra del consumible, su unidad de medida, umbral de reposición (`stockMinimo`) y reglas específicas para insumos de impresión.
- **Información que administra**: `codigo` (único, uppercase), `nombre`, `descripcion`, `categoriaBienId`, `marcaId` (opcional), `modeloId` (opcional), `unidadMedida` (default `"UNIDAD"`), `tipoInsumo` (`GENERAL`, `TONER_CARTUCHO`, `LIBRERIA`, `MERCHANDISING`, `ACCESORIO_CONSUMIBLE`), `esGenerico` (`BOOLEAN`, default `false`), `tipoImpresion` (`BN`, `COLOR`, `AMBOS`, nullable), `colorToner` (nullable), `stockMinimo` (`INTEGER.UNSIGNED`, default `0`), `atributosEspecificos` (`JSON`), `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(CategoriaBien)`, `belongsTo(Marca)`, `belongsTo(Modelo)`, `belongsToMany(Modelo, through: CompatibilidadModeloInsumo, as: "modelosCompatibles")`, `hasMany(CompatibilidadModeloInsumo, as: "compatibilidadesModelos")`, `hasMany(StockInsumo, as: "stocks")`, `hasMany(RemitoInsumoDetalle, as: "remitoDetalles")`, `hasMany(MovimientoInsumo, as: "movimientos")`.
- **Reglas y restricciones**:
  - `uq_insumos_codigo` sobre `codigo`.
  - FK compuesta `(modelo_id, marca_id) -> modelos(id, marca_id)` (`RESTRICT_CHECK`) + `CHECK chk_insumos_modelo_requiere_marca` + auto-resolución de `marcaId` en `InsumoService`.
  - `CHECK chk_insumos_toner_impresion` y validación `coherenciaTonerImpresion()`: si `tipo_insumo = 'TONER_CARTUCHO'`, `tipo_impresion` es obligatorio; en cualquier otro `tipo_insumo`, `tipo_impresion` y `color_toner` deben ser `NULL`.
- **Métodos relevantes**: Getters `identificacionCompleta`, `esTonerCartucho`, `esOriginal`, `estaEliminado`; `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarActivos()`, `buscarPorCodigo()`, `buscarPorTipo()`, `buscarPorCategoria()`.
- **Qué NO debe resolver**: Almacenar cantidades físicas en su propia tabla (el saldo por ubicación pertenece a `StockInsumo`).
- **Estado en `resources/insumo`**: CRUD con `executeWithTraceability`, bloqueo de `force`, `eliminarSiSinDependencias`, `GET /activos`, `GET /toners` (filtros `tipoImpresion`, `esGenerico`, `activo`), `GET /codigo/:codigo`, `GET /:id/stock`, `GET /:id/estructura`, `GET /:id/dependencias`, `activar`/`desactivar`/`alternar-estado`/`restaurar`.

### 5.6 `CompatibilidadModeloInsumo` (`src/db/models/compatibilidad-modelo-insumo.model.js` → tabla `compatibilidades_modelos_insumos`)
- **Qué representa**: Relación explícita N:M entre un `Modelo` de equipo (ej. impresora HP LaserJet) y un `Insumo` compatible (ej. tóner original o genérico alternativo).
- **Responsabilidad**: Permitir que múltiples modelos compartan un mismo insumo y que un modelo admita múltiples variantes (originales, genéricos, distintos colores).
- **Información que administra**: `modeloId`, `insumoId`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Modelo)`, `belongsTo(Insumo)`.
- **Reglas y restricciones**: Unicidad compuesta `uq_compatibilidades_modelo_insumo` sobre `(modelo_id, insumo_id)`. En `CompatibilidadmodeloinsumoService.create` se valida que tanto el `Modelo` como el `Insumo` existan y estén activos.
- **Métodos relevantes**: `buscarPorModelo()`, `buscarPorInsumo()`, `existeVinculo()`.
- **Qué NO debe resolver**: Control de existencias ni entregas de insumos.
- **Estado en `resources/compatibilidadmodeloinsumo`**: CRUD con `executeWithTraceability`, `GET /modelo/:modeloId`, `GET /insumo/:insumoId`, `GET /:id/detalle`.

### 5.7 `StockInsumo` (`src/db/models/stock-insumo.model.js` → tabla `stocks_insumos`)
- **Qué representa**: Existencia física actual de un `Insumo` en una `Ubicacion` determinada.
- **Responsabilidad**: Garantizar saldos no negativos por depósito/ubicación bajo control de concurrencia pesimista (`LOCK.UPDATE`).
- **Información que administra**: `insumoId`, `ubicacionId`, `cantidad` (`INTEGER.UNSIGNED`, default `0`). Sin `paranoid`.
- **Relaciones**: `belongsTo(Insumo)`, `belongsTo(Ubicacion)`.
- **Reglas y restricciones**: Unicidad compuesta `uq_stocks_insumos_insumo_ubicacion` sobre `(insumo_id, ubicacion_id)` y `CHECK chk_stocks_insumos_cantidad_no_negativa` (`cantidad >= 0`). `CAMPOS_EDITABLES = []`.
- **Métodos relevantes**: Getters `tieneDisponibilidad`, `estaAgotado`; `alcanzaPara(cantidad)`, `incrementar(cantidad)`, `descontar(cantidad)`, `buscarPorInsumo()`, `buscarPorUbicacion()`, `buscarConDisponibilidad()`, `buscarPorInsumoYUbicacion()`.
- **Qué NO debe resolver**: Mutaciones libres por CRUD sin respaldo en `MovimientoInsumo` y `Auditoria`.
- **Estado en `resources/stockinsumo`**: Bloquea `create`, `update`, `delete` y `restore` directos con `400 BadRequest`; expone `GET /`, `GET /bajo-minimo`, `GET /insumo/:insumoId`, `GET /ubicacion/:ubicacionId`, `GET /:id` y `POST /ajustar` (`AJUSTE_POSITIVO` / `AJUSTE_NEGATIVO` transaccional).

### 5.8 `RemitoInsumo` (`src/db/models/remito-insumo.model.js` → tabla `remitos_insumos`)
- **Qué representa**: Comprobante administrativo de operaciones sobre insumos consumibles.
- **Responsabilidad**: Agrupar renglones `RemitoInsumoDetalle` y gobernar su ciclo documental (`PENDIENTE` → `CONFIRMADO` o `ANULADO`), disparando al confirmarse el impacto atómico sobre `StockInsumo` y `MovimientoInsumo`.
- **Información que administra**: `numero` (único), `fecha`, `estado` (`PENDIENTE`, `CONFIRMADO`, `ANULADO`), `empleadoEmisorId`, `empleadoReceptorId`, `ordenCompraId` (opcional), `remitoProveedor` (opcional), `motivoAnulacion`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Empleado, as: "empleadoEmisor")`, `belongsTo(Empleado, as: "empleadoReceptor")`, `belongsTo(OrdenCompra)`, `hasMany(RemitoInsumoDetalle, as: "detalles")`, `hasMany(MovimientoInsumo, as: "movimientos")`.
- **Reglas y restricciones**: Unicidad `uq_remitos_insumos_numero`, `CHECK chk_remitos_insumos_motivo_anulacion` y validación `motivoRequeridoSiAnulado()`. Solo admite edición, eliminación, confirmación o anulación mientras está `PENDIENTE`.
- **Métodos relevantes**: Getters `estaPendiente`, `estaConfirmado`, `estaAnulado`, `puedeAnularse`; `validarParaConfirmacion()`, `confirmar()`, `anular(motivo)`, `buscarPorEstado()`, `buscarPendientes()`, `buscarPorNumero()`, `buscarPorInsumo()`.
- **Qué NO debe resolver**: Operaciones sobre bienes patrimoniales serializados (`Remito`).
- **Estado en `resources/remitoinsumo`**: Creación de cabecera con soporte de arreglo inline `detalles` en la misma transacción, `update`/`delete` restringidos a `PENDIENTE`, orquestación completa en `PUT /:id/confirmar` y `PUT /:id/anular`, `GET /estado/:estado`, `GET /orden-compra/:ordenCompraId`, `GET /:id/detalle`.

### 5.9 `RemitoInsumoDetalle` (`src/db/models/remito-insumo-detalle.model.js` → tabla `remito_insumo_detalles`)
- **Qué representa**: Renglón cuantitativo dentro de un `RemitoInsumo`.
- **Responsabilidad**: Especificar qué `Insumo`, qué `cantidad > 0` y qué `tipoOperacion` (`INGRESO`, `ENTREGA`, `TRASLADO`, `DEVOLUCION`, `BAJA`) se ejecuta, junto con las ubicaciones y el destinatario de consumo cuando corresponde.
- **Información que administra**: `remitoInsumoId`, `insumoId`, `tipoOperacion`, `cantidad`, `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoDestinoId`, `oficinaDestinoId`, `direccionDestinoId`, `observaciones`. Sin `paranoid`.
- **Relaciones**: `belongsTo(RemitoInsumo)`, `belongsTo(Insumo)`, `belongsTo(Ubicacion)` (`ubicacionAnterior`, `ubicacionNueva`), `belongsTo(Empleado, as: "empleadoDestino")`, `belongsTo(Oficina, as: "oficinaDestino")`, `belongsTo(Direccion, as: "direccionDestino")`, `hasMany(MovimientoInsumo, as: "movimientos")`.
- **Reglas y restricciones**:
  - `CHECK chk_remito_insumo_detalles_coherencia` y validación `coherenciaPorTipoOperacion()`:
    - `cantidad > 0`.
    - `INGRESO`: requiere `ubicacionNuevaId`, prohíbe `ubicacionAnteriorId` y destinatarios.
    - `TRASLADO`: requiere `ubicacionAnteriorId <> ubicacionNuevaId`, prohíbe destinatarios.
    - `ENTREGA`: requiere `ubicacionAnteriorId`, prohíbe `ubicacionNuevaId` y exige **exactamente un destinatario XOR** (`empleadoDestinoId`, `oficinaDestinoId` o `direccionDestinoId`).
    - `DEVOLUCION`: requiere `ubicacionNuevaId`, prohíbe `ubicacionAnteriorId` y admite hasta una referencia de destinatario origen.
    - `BAJA`: requiere `ubicacionAnteriorId`, prohíbe `ubicacionNuevaId` y destinatarios.
  - En `RemitoinsumodetalleService`, `create`, `update` y `delete` bloquean con `LOCK.UPDATE` la cabecera `RemitoInsumo` y rechazan cualquier cambio si ya no está `PENDIENTE`.
- **Métodos relevantes**: `esIngreso()`, `esEntrega()`, `esTraslado()`, `esDevolucion()`, `esBaja()`, getters `tipoDestinatario`, `destinatarioId`, `obtenerResumenOperacion()`, `buscarPorRemitoInsumo()`, `buscarPorInsumo()`.
- **Qué NO debe resolver**: Modificar `StockInsumo` por su cuenta antes de que se confirme `RemitoInsumo`.
- **Estado en `resources/remitoinsumodetalle`**: CRUD protegido por estado `PENDIENTE` de cabecera + `executeWithTraceability`, `GET /remito-insumo/:remitoInsumoId`, `GET /insumo/:insumoId`, `GET /:id/detalle`.

### 5.10 `MovimientoInsumo` (`src/db/models/movimiento-insumo.model.js` → tabla `movimientos_insumos`)
- **Qué representa**: Asiento histórico, cronológico e inmutable de variación de stock sobre un `Insumo`.
- **Responsabilidad**: Proveer trazabilidad completa de quién, cuándo, cuánto, desde/hacia qué ubicación, bajo qué remito u orden de compra y para qué destinatario se movió cada insumo.
- **Información que administra**: `insumoId`, `remitoInsumoId` (opcional), `remitoInsumoDetalleId` (opcional), `ordenCompraId` (opcional), `empleadoId` (operador responsable), `tipoMovimiento` (`INGRESO`, `ENTREGA`, `TRASLADO`, `DEVOLUCION`, `BAJA`, `AJUSTE_POSITIVO`, `AJUSTE_NEGATIVO`), `cantidad` (`> 0`), `ubicacionAnteriorId`, `ubicacionNuevaId`, `empleadoDestinoId`, `oficinaDestinoId`, `direccionDestinoId`, `fecha`, `descripcion`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Insumo)`, `belongsTo(RemitoInsumo)`, `belongsTo(RemitoInsumoDetalle)`, `belongsTo(OrdenCompra)`, `belongsTo(Empleado, as: "empleado")`, `belongsTo(Ubicacion)` (`ubicacionAnterior`, `ubicacionNueva`), `belongsTo(Empleado, as: "empleadoDestino")`, `belongsTo(Oficina, as: "oficinaDestino")`, `belongsTo(Direccion, as: "direccionDestino")`.
- **Reglas y restricciones**: `CHECK chk_movimientos_insumos_cantidad` (`cantidad > 0`). Hooks `beforeUpdate` y `beforeDestroy` lanzan error garantizando **inmutabilidad absoluta**. Incluido en `NON_AUDITED_MODELS` de `GenericService`.
- **Métodos relevantes**: `esIngreso()`, `esEntrega()`, `esTraslado()`, `esDevolucion()`, `esBaja()`, `esAjuste()`, `obtenerResumen()`, `buscarHistorialPorInsumo()`, `buscarPorRemitoInsumo()`, `buscarPorTipo()`, `buscarPorPeriodo()`.
- **Qué NO debe resolver**: Edición o borrado manual; las correcciones de inventario se registran mediante nuevos asientos `AJUSTE_POSITIVO` / `AJUSTE_NEGATIVO`.
- **Estado en `resources/movimientoinsumo`**: Solo lectura por API (`GET /`, `GET /insumo/:insumoId`, `GET /tipo/:tipoMovimiento`, `GET /remito-insumo/:remitoInsumoId`, `GET /:id`, `GET /:id/detalle`); `create`, `update`, `delete` y `restore` bloqueados externamente.

---

## 6. Subdominio Acceso y Auditoría

### 6.1 `Usuario` (`src/db/models/usuario.model.js` → tabla `usuarios`)
- **Qué representa**: Cuenta de acceso digital al sistema vinculada obligatoriamente a un `Empleado` (relación 0..1 desde `Empleado`).
- **Responsabilidad**: Gestionar credenciales, tokens de verificación/contraseña, bloqueos por intentos fallidos y estado de acceso.
- **Información que administra**: `empleadoId` (único), `username` (único), `apodo` (único), `password`, `email` (único), `activo`, `token`, `tokenExpiration`, `passwordSetupToken`, `passwordSetupTokenExpiration`, `passwordSetupUsedAt`, `cantidadIntentosLoggin`, `bloqueado`, `bloqueoExpiration`, `ultimoIngreso`, `emailVerificado`, `observaciones`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsTo(Empleado)`, `belongsToMany(Rol)` / `hasMany(UsuarioRol)`, `hasMany(Auditoria)`.
- **Reglas y restricciones**: `empleadoId` único y obligatorio (`usuarios_empleado_id_empleados_fkey`). `toJSON()` oculta `password`, `token`, `passwordSetupToken` y expone `nombre`, `apellido`, `dni` delegados desde `this.empleado`.
- **Métodos relevantes**: `verificarPassword()`, `cambiarPassword()`, `estaActivo()`, `activar()`, `desactivar()`, `buscarPorEmpleado()`, `buscarPorCredencial()`.
- **Qué NO debe resolver**: Datos laborales del empleado ni lógica de inventario patrimonial.
- **Estado en `resources/usuario`**: Implementación completa con scopes (`src/db/scopes/usuario.scope.js`), transacciones multi-modelo (`Empleado`, `UsuarioRol`, `Auditoria`), emails y recuperación de contraseña.

### 6.2 `Rol` (`src/db/models/rol.model.js` → tabla `roles`)
- **Qué representa**: Perfil de autorización dentro del esquema RBAC.
- **Responsabilidad**: Agrupar permisos de API por recurso y definir jerarquía de nivel de acceso.
- **Información que administra**: `nombre` (único, uppercase), `descripcion`, `nivel`, `activo`, `deletedAt` (`paranoid: true`).
- **Relaciones**: `belongsToMany(Usuario)` / `hasMany(UsuarioRol)`, `belongsToMany(Permiso)` / `hasMany(RolPermiso)`.
- **Reglas y restricciones**: `nombre` único (2..50).
- **Métodos relevantes**: `estaActivo()`, `activar()`, `desactivar()`, `alternarEstado()`, `buscarPorNombre()`, `buscarActivos()`.
- **Qué NO debe resolver**: Asignación directa de permisos sin `RolPermiso` ni reglas organizacionales.
- **Estado en `resources/rol`**: CRUD, guard de dependencias, `GET /activos`, `PUT /:id/activar`, `PUT /:id/desactivar`.

### 6.3 `Permiso` (`src/db/models/permiso.model.js` → tabla `permisos`)
- **Qué representa**: Capacidad autorizable para una acción concreta sobre un recurso del sistema.
- **Responsabilidad**: Definir códigos únicos en minúsculas con formato `acción recurso`, por ejemplo `ver empleado`, `crear bien`, `editar remito` o `borrar usuario`.
- **Información que administra**: `accion` (única), `descripcion`, `puedeVer`. Sin `paranoid`.
- **Reglas de autorización**: Las rutas consultan `ver <recurso>`, las altas `crear <recurso>`, las modificaciones y operaciones de dominio `editar <recurso>`, y las bajas `borrar <recurso>`. `puedeVer` es verdadero únicamente para permisos cuya acción es `ver`.
- **Asignación inicial**: `ADMIN` recibe las cuatro acciones sobre todos los recursos; `DIRECTOR` y `EMPLEADO`, solo `ver`; `ENCARGADO`, `ver` y `editar`. Son valores por defecto administrables luego desde el sistema.
- **Relaciones**: `belongsToMany(Rol)` / `hasMany(RolPermiso)`.
- **Reglas y restricciones**: Índice único `permisos_accion_unique`.
- **Métodos relevantes**: Getter `codigo` (alias de `accion`), `buscarPorAccion()`, `buscarPorCodigo()`.
- **Qué NO debe resolver**: Lógica de negocio de los endpoints ni asignación directa a usuarios.
- **Estado en `resources/permiso`**: CRUD, guard de dependencias, `GET /accion/:accion`.

### 6.4 `UsuarioRol` (`src/db/models/usuario-rol.model.js` → tabla `usuarios_roles`)
- **Qué representa**: Tabla puente N:N entre `Usuario` y `Rol`.
- **Responsabilidad**: Vincular roles asignados a cada usuario.
- **Información que administra**: `usuarioId`, `rolId`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Usuario)`, `belongsTo(Rol)` (`CASCADE` / `CASCADE`).
- **Reglas y restricciones**: Unicidad compuesta `uq_usuarios_roles_usuario_rol`.
- **Métodos relevantes**: `buscarPorUsuario()`, `buscarPorRol()`, `existeVinculo()`.
- **Qué NO debe resolver**: Lógica de autenticación o permisos individuales.
- **Estado en `resources/usuariorol`**: Creación/lectura/eliminación (protege rol admin contra revocación). Sin `PUT`.

### 6.5 `RolPermiso` (`src/db/models/rol-permiso.model.js` → tabla `roles_permisos`)
- **Qué representa**: Tabla puente N:N entre `Rol` y `Permiso`.
- **Responsabilidad**: Vincular permisos asignados a cada rol.
- **Información que administra**: `rolId`, `permisoId`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Rol)`, `belongsTo(Permiso)` (`CASCADE` / `CASCADE`).
- **Reglas y restricciones**: Unicidad compuesta `uq_roles_permisos_rol_permiso`.
- **Métodos relevantes**: `buscarPorRol()`, `buscarPorPermiso()`, `existeVinculo()`.
- **Qué NO debe resolver**: Lógica de usuario.
- **Estado en `resources/rolpermiso`**: Creación/lectura/eliminación. Sin `PUT`.

### 6.6 `Session` (`src/db/models/session.model.js` → tabla `sessions`)
- **Qué representa**: Sesión persistida de autenticación / SSO.
- **Responsabilidad**: Almacenar tokens de sesión por `subject` y su expiración.
- **Información que administra**: `sessionId` (UUID PK), `subject`, `ssoToken`, `expiresAt`. Sin `paranoid`.
- **Relaciones**: Ninguna en `init-models.js`.
- **Reglas y restricciones**: `toJSON()` oculta `ssoToken`.
- **Métodos relevantes**: `haExpirado()`, `estaVigente()`, `buscarPorSubject()`, `buscarVigentes()`, `eliminarExpiradas()`.
- **Qué NO debe resolver**: Datos de usuario o permisos.
- **Estado en `resources/session`**: `POST /login`, `POST /logout`, `POST /register`.

### 6.7 `Auditoria` (`src/db/models/auditoria.model.js` → tabla `auditorias`)
- **Qué representa**: Registro técnico de auditoría de acciones ejecutadas por usuarios sobre cualquier entidad del sistema.
- **Responsabilidad**: Dejar evidencia inmutable de quién realizó una acción, cuándo, desde dónde y con qué cambio de valores.
- **Información que administra**: `usuarioId` (opcional), `entidadTipo`, `entidadId`, `accion`, `valoresAnteriores` (`JSON`), `valoresNuevos` (`JSON`), `direccionIp`, `userAgent`, `fecha`. Sin `paranoid`.
- **Relaciones**: `belongsTo(Usuario)` (`usuarioId` nullable). Sin FKs hacia entidades auditadas.
- **Reglas y restricciones**: Hooks `beforeUpdate` y `beforeDestroy` lanzan error (inmutable). `NON_AUDITED_MODELS` excluye `Auditoria`, `MovimientoBien` y `MovimientoInsumo` para evitar recursividad o duplicidad con bitácoras históricas.
- **Métodos relevantes**: `buscarPorEntidad()`, `buscarPorUsuario()`, `buscarPorAccion()`, `buscarPorPeriodo()`.
- **Qué NO debe resolver**: Reemplazar la trazabilidad patrimonial (`MovimientoBien`), el kardex de stock (`MovimientoInsumo`) ni la documentación de entregas (`Remito` / `RemitoInsumo`).
- **Estado en `resources/auditoria`**: Solo lectura + creación interna; `update`/`delete`/`restore` bloqueados. Integrado transversalmente en todos los servicios mediante `executeWithTraceability`.
