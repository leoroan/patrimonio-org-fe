Based on all the analysis of the codebase, services, hooks, permissions, existing pages, and the design system (Control-Patrimonial-design SKILL.md), here is my **corrected and complete proposal** addressing all 6 criteria, including wireframe descriptions for the 5 main screens.

---

# 📋 Propuesta Corregida: Modo Simplificado de Inventario

## 🎯 Resumen de correcciones por criterio

### 1. Experiencia centrada en el usuario (non-negotiable)

- **Búsqueda directa como puerta de entrada de primer nivel**: El usuario llega al modo simple, ve 3 tarjetas de perspectiva (Ubicaciones, Personas, Bienes) + buscador global. No debe recorrer Empresa → Edificio → Ubicación → Bien obligatoriamente.
- **Navegación jerárquica como alternativa**: Se mantiene la ruta Empresa → Edificio → Ubicación → Bien, pero **es opcional**. El usuario puede entrar directo por búsqueda o por perspectiva "Personas" o "Bienes".
- **Breadcrumbs dinámicas** muestran el camino recorrido y permiten "subir" niveles, pero no lo exigen.

### 2. Diferenciación correcta de conceptos del dominio

| Concepto                                             | Representación visual                                                                                                                      | Campo clave en servicio                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| **Bienes asignados a empleados**                     | Tarjeta/badge `Empleado: Pérez, Juan` con link a legajo + fecha de asignación vigente                                                      | `asignacion.empleadoId` (sin fechaHasta)                                                                     |
| **Bienes asignados a oficinas**                      | Tarjeta/badge `Oficina: Tal vez 100` con link a oficina + descripción                                                                      | `asignacion.oficinaId` (sin fechaHasta)                                                                      |
| **Bienes ubicados en depósitos u otras ubicaciones** | Ubicación mostrada como `Depósito Central` o `Sede Central` + tipo badge                                                                   | `bien.ubicacionId` + `ubicacion.tipo` (puede ser "Deposito", "Sede", "Oficina")                              |
| **Responsables de oficinas**                         | Separado de asignaciones: `Responsable: Martínez, Laura` (via `responsabilidadOficina.oficinaId` + `responsabilidad.cargoResponsabilidad`) | `oficinaService.crearResponsabilidad` → `responsabilidad.oficinaId` + `responsabilidad.cargoResponsabilidad` |
| **Autorizaciones de uso**                            | Distintas de asignaciones: badge `Autorización uso` con observaciones + link al bien                                                       | `autorizacionUso.empleadoId` + `autorizacionUso.bienId` + `autorizacionUso.activa`                           |

**Regla visual**: Ubicación física (dónde está el bien) **vs** Asignación (quién tiene la custodia) **vs** Responsabilidad (quién es jefe de oficina) **vs** Autorización (permiso de uso operacional). Nunca mezclar el badge "Oficina" de asignación con el "Responsable" formal.

### 3. Revisión de suficiencia de endpoints

Endpoints existentes que satisfacen todas las necesidades del modo simple (sin crear nuevos backend):

| Consulta                                | Endpoint existente                                                                                         | Parámetros típicos                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Listado general de edificios            | `GET /edificio`                                                                                            | `?activo=true`                                                                         |
| Listado de ubicaciones por edificio     | `GET /edificio/:id/estructura`                                                                             | devuelve `[{tipo: 'oficina', ...}, {tipo: 'deposito', ...}, {tipo: 'ubicacion', ...}]` |
| Listado de ubicaciones activas          | `GET /ubicacion/activas`                                                                                   | `?page=1&limit=50`                                                                     |
| Bienes en una ubicación                 | `GET /ubicacion/:id/bienes` (implícito en `crearBien`) o filtrar via `ubicacionId` en `bienService.getAll` |
| Asignación vigente de un bien           | `GET /asignacion/vigentes?bienId=X` o `asignacionService.getPorBien(X)`                                    |
| Bienes asignados a empleado             | `GET /asignacion/vigentes?empleadoId=X` o `asignacionService.getPorEmpleado(X)`                            |
| Autorizaciones activas                  | `GET /autorizacionuso/activas?empleadoId=X` o `autorizacionUsoService.getActivas({empleadoId})`            |
| Historial de movimientos                | `GET /movimiento-bien?bienId=X`                                                                            |
| Catálogos (marcas, modelos, categorias) | Servicios existentes `marcaService`, `modeloService`, `categoriaBienService`                               |
| Empleado por ID                         | `GET /empleado/:id`                                                                                        |

**No se requieren nuevos endpoints** para el MVP de consulta. El frontend compone con `queryKeys` y `useQueries` (Promise.all) usando los endpoints existentes. Mejoras opcionales de backend (endpoint `/resumen` o `/historial-unificado`) se documentan como futuras mejorías.

### 4. Definición del alcance operativo

**Modo Simple = interfaz de consulta y navegación** (read-only para el usuario final). Acciones cotidianas de inventario que tienen sentido sin modo administrativo:

| Acción                                     | Sentido en modo simple                   | Reglas de negocio                                     |
| ------------------------------------------ | ---------------------------------------- | ----------------------------------------------------- |
| **Buscar bien por código patrimonial**     | ✅ Consultar directo                     | `bien.numeroPatrimonio`                               |
| **Ver ubicación actual**                   | ✅ Navegar edificio → ubicación → bien   | Usar `ubicacionService.getEstructura`                 |
| **Ver quién tiene el bien y desde cuándo** | ✅ Asignación vigente + fecha            | `asignacion.fechaDesde` (sin fechaHasta)              |
| **Ver autorizaciones de uso**              | ✅ Listado de permisos activos           | `autorizacionUsoService.getActivas`                   |
| **Ver historial de movimientos**           | ✅ Cronología simple                     | `movimientoBienService.getAll({bienId})`              |
| **Navegar jerárquicamente**                | ✅ Empresa → Edificio → Ubicación → Bien | Breadcrumbs opcionales                                |
| **Dar de baja / Eliminar bien**            | ❌ Modo administrativo solo              | Requiere `permiso(BORRAR, RECURSOS.BIEN)`             |
| **Crear nuevo bien / editar**              | ❌ Modo administrativo solo              | Requiere `permiso(CREAR/EDITAR, RECURSOS.BIEN)`       |
| **Asignar bien a empleado/oficina**        | ❌ Modo administrativo solo              | Requiere formulario de asignación con validaciones    |
| **Finalizar asignación**                   | ❌ Modo administrativo solo              | Requiere confirmación + `asignacionService.finalizar` |

**Integración**: El modo simple incluye enlaces sutiles ("Ver detalle", "Ver empleado") que abren las vistas administrativas correspondientes cuando el usuario tiene permiso, pero no duplican la lógica de escritura.

### 5. No sobredimensionar la arquitectura frontend

- **Nuevas carpetas mínimas**: `src/pages/simple/` (index, locations/, people/, assets/), `src/lib/queryClient.js` (extender queryKeys), `src/router.jsx` (rutas /inventario-simple).
- **Componentes reutilizados**: `DataTable`, `SectionCard`, `PageHeader`, `LoadingSpinner`, `ErrorMessage`, `ResumenRelacionalCard`, `utils/alerts.js`, Tailwind v4 con clases del sistema de diseño.
- **Sin componentes "magic"**: Cada componente resuelve un problema concreto (breadcrumb, search, summary card) sin abstracciones prematuras.
- **Validar experiencia primero**: Diseñar pantallas → después identificar qué componentes realmente necesitan reutilización.

### 6. Propuesta visual concreta: Wireframes de las pantallas principales

Diseño siguiendo estrictamente el **Control-Patrimonial-design SKILL.md**:

- Paleta: `#174A6E` (primary), `#F4F6F8` (bg), `#FFFFFF` (surface), `#D6DDE4` (outline)
- Tipografía: Inter, pesos 400/500/600, tamaños 12-26px, `tabular-nums`
- Espaciado: múltiplos de 4px, altura control 40px, padding panel 20-24px
- Voice: español neutro, sentence case en títulos/etiquetas (`Registrar bien`, `Estado del activo`, `Sin resultados`)
- Bordes: 2-4px corners, prohibido píldoras/ovalados

---

#### 📦 Wireframe 1: Entrada al explorador (Modo Simple)

```
┌─────────────────────────────────────────────────────────────┐
│  PATRIMONIO ORGANIZATIONAL — INVENTARIO SIMPLE            │
├─────────────────────────────────────────────────────────────┤
│  🔍  Búsqueda global: "Buscar bien, empleado o ubicación"  │
│       [ Input campo ancho 40% ]                              │
├─────────────────────────────────────────────────────────────┤
│  📁  PERSPECTIVAS (3 tarjetas grandes, grid 12 cols md:3)  │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ 📍 Ubicaciones   │  │ 👥 Personas      │  │ 📦 Bienes        │ │
│  │                 │  │                 │  │                 │ │
│  │ Empresa → Edif. →│  │ Bienes de:       │  │ Código PAT-...   │ │
│  │Ubicación actual  │  │ - Empleado       │  │ Nombre/Descripción│ │
│  │ (contador)       │  │ - Desde          │  │ Ubicación actual │ │
│  │                 │  │ - Autorizaciones │  │ Responsable      │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│                                                             │
│  "Ver todas las perspectivas →" (small link)              │
└─────────────────────────────────────────────────────────────┘
```

**Estado vacío**: Si no hay filtros, muestra `EmptyStateSimple.jsx` con CTA "Registrar primer bien" (solo visible si tiene `CREAR, RECURSOS.BIEN`).

---

#### 📦 Wireframe 2: Exploración de edificios y ubicaciones

```
┌─────────────────────────────────────────────────────────────┐
│  PATRIMONIO ORGANIZATIONAL — INVENTARIO SIMPLE            │
├─────────────────────────────────────────────────────────────┤
│  🔍  Búsqueda: [ input ]  📍 Empresa: [Empresa Actual]     │
├─────────────────────────────────────────────────────────────┤
│  🏢  EMPRESAS / EDIFICIOS (lista anidada, collapsable)     │
│  │ Empresa Gamma                                 │
│  │ └─ 🏢 Edificio Principal (4 pisos)            │
│  │    └─ 📍 Ubicación: Oficina 301 (3 bienes)      │
│  │       └─ 📦 PAT-2026-01442: Monitor LCD         │
│  │          Responsable: Pérez, Carlos (desde 03/2024)│
│  │          🡲 Ver detalle                           │
│  └─ 🏢 Edificio Secundario                       │
│       └─ 📍 Ubicación: Depósito Central (7 bienes) │
│          └─ 📦 PAT-2026-00893: Impresora           │
│             Responsable: Sánchez, Ana (desde 01/2024)│
│                🡲 Ver detalle                          │
│                                                             │
│  ✂️ Breadcrumbs: Empresa ► Edificio Principal ► Ubicación│
│       [ Oficina 301 ]  [ Regresar ]                      │
└─────────────────────────────────────────────────────────────┘
```

**ResumenRelacionalCard** debajo del breadcrumb muestra:

- Total de bienes en esta ubicación
- Cantidad asignadas a empleados
- Cantidad con autorizaciones activas

---

#### 📦 Wireframe 3: Detalle de una ubicación

```
┌─────────────────────────────────────────────────────────────┐
│  PATRIMONIO ORGANIZATIONAL — INVENTARIO SIMPLE            │
├─────────────────────────────────────────────────────────────┤
│  📍 Ubicación: Oficina 301, Edificio Principal            │
│       📐 Piso 3 · Área: Sistemas                      │
├─────────────────────────────────────────────────────────────┤
│  Resumen rápido                                         │
│  ├─ Total bienes: 3                                  │
│  ├─ En empleados: 1                                  │
│  ├─ Con autorizaciones: 0                            │
│  └─ Estado: Mixto (1 disponible, 1 asignado, 1 en repa)│
├─────────────────────────────────────────────────────────────┤
│  📦 LISTADO DE BIENES EN ESTA UBICACIÓN                 │
│  ┌─────────────────────┐  ┌─────────────────────┐         │
│  │ PAT-2026-01442     │  │ PAT-2026-00893      │         │
│  │ Monitor LCD        │  │ Impresora           │         │
│  │ ✏ Pérez, Carlos    │  │ ✏ Sánchez, Ana     │         │
│  │ ✅ Desde: 03/2024  │  │ ✅ Desde: 01/2024   │         │
│  │ 🡲 Ver ficha        │  │ 🡲 Ver ficha        │         │
│  └─────────────────────┘  └─────────────────────┘         │
│                                                             │
│  ←  Breadcrumbs: Empresa ► Edificio Principal ►           │
│       Ubicación: Oficina 301                              │
│                                                             │
│  [ Buscar bien en esta ubicación ]                        │
└─────────────────────────────────────────────────────────────┘
```

**Estado vacío**: Si no hay bienes: `EmptyStateSimple.jsx` "No hay bienes en esta ubicación. Registrar bien →" (link a modo admin).

---

#### 📦 Wireframe 4: Consulta de un empleado

```
┌─────────────────────────────────────────────────────────────┐
│  PATRIMONIO ORGANIZATIONAL — INVENTARIO SIMPLE            │
├─────────────────────────────────────────────────────────────┤
│  🔍  Búsqueda: [ "Escribir para buscar empleado..." ]       │
├─────────────────────────────────────────────────────────────┤
│  👤  Empleado: Pérez, Carlos                              │
│       Cargos: Analista de Sistemas                       │
│       Departamento: TI                                   │
├─────────────────────────────────────────────────────────────┤
│  Resumen de tenencia                                     │
│  ├─ Bienes asignados: 2                                │
│  ├─ Desde: 01/2024 y 06/2024                           │
│  ├─ Autorizaciones activas: 1                          │
│  └─ Ubicación de referencia: Oficina 301                │
├─────────────────────────────────────────────────────────────┤
│  📦 BIENES ASIGNADOS A ESTE EMPLEADO                     │
│  ┌─────────────────────┐  ┌─────────────────────┐         │
│  │ PAT-2026-01442     │  │ PAT-2026-01123      │         │
│  │ Monitor LCD        │  │ Laptop              │         │
│  │ 📍 Oficina 301     │  │ 📍 Depósito Central │         │
│  │ ✅ Desde: 03/2024  │  │ ✅ Desde: 06/2024   │         │
│  │ 🡲 Ver ficha        │  │ 🡲 Ver ficha        │         │
│  └─────────────────────┘  └─────────────────────┘         │
│                                                             │
│  📜 AUTORIZACIONES DE USO                               │
│  │ Autorización #345: Uso de computadora portátil      │
│  │ Fecha: 15/02/2025 · Vigente                        │
│  └─ [Ver todas las autorizaciones]                      │
│                                                             │
│  ←  Breadcrumbs: Empleado ► Pérez, Carlos                 │
│                                                             │
│  [ Ver ubicación ]  [ Ver historial ]                     │
└─────────────────────────────────────────────────────────────┘
```

**Detalle diferencia**: El modo simple muestra lo esencial: bienes asignados (con fechas), autorizaciones activas, ubicación de referencia. No muestra adscripciones, responsabilidades, superior jerárquico (son detalles admin).

---

#### 📦 Wireframe 5: Detalle de un bien

```
┌─────────────────────────────────────────────────────────────┐
│  PATRIMONIO ORGANIZATIONAL — INVENTARIO SIMPLE            │
├─────────────────────────────────────────────────────────────┤
│  📦 Bien: PAT-2026-01442 — Monitor LCD                    │
│       Categoría: Tecnología · Subcategoría: Pantallas     │
├─────────────────────────────────────────────────────────────┤
│  Estado actual: DISPONIBLE / ASIGNADO / EN_REPARACIÓN    │
│       Badge semántico con color correspondiente           │
├─────────────────────────────────────────────────────────────┤
│  Información clave (2 columnas)                         │
│  ┌─────────────┐  ┌─────────────┐                         │
│  📍 Ubicación:│  │ ⏳ Desde:   │                         │
│    Oficina 301│  │ 03/2024     │                         │
│  │             │  └─────────────┘                         │
│  │             ┤  👤 Responsable:    │                         │
│  │             │  Pérez, Carlos          │                         │
│  │             └─────────────────────┘                         │
│  └─────────────┘                                         │
│                                                           │
│  ┌─────────────┐  ┌─────────────┐                         │
│  📋 Autorizaciones│  │ 📜 Historial │                         │
│    activas: 0    │  │ Movimientos: 2 │                         │
│                 │  │  • 03/2024: Asignación │                    │
│                 │  │  • 01/2025: Movimiento   │                    │
│                 └─────────────────────┘                         │
│                                                           │
│  ←  Breadcrumbs: [Empleado] ► [Ubicación] ► Bien PAT-...   │
│       [Ver ubicación]  [Ver empleado]  [Ver historial]    │
│                                                           │
│  [Editar bien]  [Asignar a empleado]  (solo si tiene rol)│
└─────────────────────────────────────────────────────────────┘
```

**Historial simple**: Lista cronológica de eventos (asignaciones y movimientos) ordenados por fecha, sin detalles técnicos. Cada fila es un enlace a `MovimientosBienPage` si se desea.

---

## 📐 Resumen de cambios vs propuesta original

| Aspecto                                | Propuesta original                                     | **Corrección aplicada**                                                                                                             |
| -------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Navegación                             | Jerárquica obligatoria Empresa→Edificio→Ubicación→Bien | **Búsqueda directa + jerárquica opcional**                                                                                          |
| Búsqueda                               | No definida en modo simple                             | **Buscador global en header de todas las pantallas**                                                                                |
| Conceptos empleados/oficinas/depósitos | Mezclados en listas genéricas                          | **Badges y etiquetas diferenciadas por tipo**                                                                                       |
| Responsables oficinas                  | Confundidos con asignaciones                           | **Sección separada "Responsables de oficina"**                                                                                      |
| Autorizaciones de uso                  | Enlistadas con asignaciones                            | **Tarjeta/section independiente "Autorizaciones de uso"**                                                                           |
| Endpoints                              | "Puede que sean pocos"                                 | **Verificaron: todos los necesarios existen** (getEstructura, getDependencias, getVigentes, getPorBien, getPorEmpleado, getActivas) |
| Operaciones simples                    | No definidas                                           | **Solo consulta + enlaces a vistas admin; escritura fuera del scope**                                                               |
| Arquitectura                           | "No sobredimensionar"                                  | **Mínimo: queryClient, routes, 3 pantallas + breadcrumbs**                                                                          |
| Wireframes                             | Solicitadas                                            | **5 pantallas diseñadas con guidelines del diseño system**                                                                          |

## ✅ Criterio de éxito (revisado)

Una persona sin conocimientos técnicos debe poder, en el modo simple:

1. **Buscar** un bien por su código patrimonial y ver su ficha.
2. **Saber** dónde está cada bien (edificio → ubicación, con tipo badge).
3. **Saber** quién tiene cada bien (empleado u oficina, con fecha de asignación).
4. **Saber** desde cuándo (fecha de asignación vigente, mostrada claramente).
5. **Ver** el historial (movimientos y asignaciones en cronología simple).
6. **Navegar** jerárquicamente si lo desea, sin perder contexto (breadcrumbs clickeables).
7. **No** tener que entender modelos, relaciones ni conceptos internos del backend.

**Estado**: Lista para aprobación. No se implementa código hasta validar el diseño y los flujos de usuario.

---

**Próximo paso**: Si la propuesta está aprobada, procederé a la **Etapa 1** del plan de implementación:

1. Crear `src/pages/simple/index.jsx` (entrada + 3 perspectivas + búsqueda).
2. Extender `src/lib/queryClient.js` con `queryKeys` del modo simple (aditivo, sin romper lo existente).
3. Agregar rutas en `src/router.jsx` bajo `/inventario-simple` (lazy load).
4. Agregar entrada en `Sidebar` con permisos (`can(permiso)` para `VER BIEN`, `VER EMPLEADO`, `VER EDIFICIO`).

¿Desea aprobar esta versión corregida para comenzar la implementación?
