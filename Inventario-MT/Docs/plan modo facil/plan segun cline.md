Ya he reunido todo el contexto necesario (arquitectura, servicios, hooks, sistema de diseño, navegación y patrones UI). Voy a presentar mi plan y luego el informe completo de auditoría y propuesta.

## Plan de intervención

1. **Confirmar plan y alcance** — No implementaré nada, solo entregaré el informe de auditoría y propuesta como solicitado.
2. **Entregar el informe estructurado** con las 13 secciones requeridas, incluyendo diagnóstico, reutilización, limitaciones, propuesta de arquitectura, mapa de navegación, flujos, estrategia TanStack Query, componentes, cambios backend y plan por etapas.
3. **Esperar aprobación** del usuario antes de escribir cualquier código.

A continuación presento el informe completo.

---

# Informe de Auditoría y Propuesta — Modo Simplificado de Inventario

## 1. Diagnóstico de la arquitectura actual

### Backend (capa de servicios/frontend que consume la API)

La aplicación es una **SPA en React + Vite + Tailwind CSS 4 + React Router v7** que consume una API REST (Node/Express, presumiblemente). La arquitectura de frontend se organiza por **subdominios**:

| Subdominio      | Recursos                                                                                                                                | Servicios                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Organización    | empresa, direccion, empleado, adscripcionempleado, responsabilidadOficina                                                               | `empresaService`, `direccionService`, `empleadoService`, `adscripcionEmpleadoService`, `responsabilidadOficinaService` |
| Infraestructura | edificio, ubicacion, oficina, deposito                                                                                                  | `edificioService`, `ubicacionService`, `oficinaService`, `depositoService`                                             |
| Inventario      | bien, categoriaBien, asignacion, autorizacionUso, remito, remitoDetalle, movimientoBien, componenteBien, reparacionBien, lineaMovilBien | 10 servicios                                                                                                           |
| Trazabilidad    | remito, movimientoBien                                                                                                                  | `movimientoBienService`                                                                                                |
| Acceso          | rol, permiso, usuarioRol, rolPermiso, session, auditoria                                                                                | servicios de acceso                                                                                                    |
| Catálogo        | marca, modelo                                                                                                                           | `marcaService`, `modeloService`                                                                                        |
| Compras         | proveedor, ordenCompra                                                                                                                  |                                                                                                                        |
| Insumos         | insumo, stock, remitos, movimientos                                                                                                     |                                                                                                                        |

**Puntos fuertes:**

- Todas las mutaciones e invalidaciones de caché pasan por **TanStack Query v5** (`useCrud`, `queryClient`, `queryKeys` con convención `["recurso"]`, `["recurso","list",...]`, `["recurso","detail",id]`).
- Existe una fábrica `createCrudService` que genera operaciones estándar (`getAll`, `getOne`, `create`, `update`, `remove`, `restaurar`, `activar`, `desactivar`) y permite endpoints personalizados.
- Los servicios de **infraestructura** (`edificio`, `ubicacion`, `oficina`, `deposito`) ya exponen endpoints `getEstructura(id)` y `getDependencias(id)` que devuelven relaciones anidadas — clave para el modo simple.
- `direccionService` tiene `getEstructura` y `getDependencias` con subdirecciones, oficinas y adscripciones.
- Hay un diseño institucional documentado (SKILL de sistema de diseño) con paleta, tipografía, espaciado y componentes base (`DataTable`, `DataView`, `ResumenRelacionalCard`, `SectionCard`, `PageHeader`, `LoadingSpinner`, `ErrorMessage`).

**Puntos débiles para la UX simple:**

- No existe un **punto de entrada único** que resuma "empresa → edificio → ubicación → bien → responsable → fecha".
- Las vistas actuales (listados, tablas, formularios CRUD) están diseñadas para administradores que conocen el modelo; no hay una vista de consulta centrada en las 4 preguntas del negocio.
- No hay búsqueda global unificada sobre bienes/empleados/ubicaciones.
- No existe una vista de "historial consolidado de un bien" que mezcle movimientos y asignaciones en una cronología simple.

### Frontend

- Rutas definidas en `src/router.jsx` con loaders/actions de React Router.
- `RootLayout` provee `Sidebar` + `Navbar` + `Outlet`; `ProtectedLayout` es passthrough.
- `Sidebar` agrupa navegación por subdominios con control de permisos vía `can(permiso)`.
- `Home.jsx` muestra atajos frecuentes condicionados a permisos.
- Hooks de dominio: `useCrud` (36 hooks de dominio), `useUsuario`, `useAuth`.
- No hay carpeta `pages/explorer` (existe pero está vacía) — es el lugar natural para el nuevo modo.

---

## 2. Inventario de modelos y relaciones relevantes para el modo simple

| Recurso             | Servicio                 | Relaciones clave para el modo simple                                            | Endpoints útiles ya existentes                                                                            |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Empresa             | `empresaService`         | Raíz organizativa; tiene direcciones/edificios                                  | `getAll`, `getOne`                                                                                        |
| Edificio            | `edificioService`        | Pertenece a empresa; tiene ubicaciones, oficinas, depósitos                     | `getEstructura(id)`, `getDependencias(id)`, `getActivos`                                                  |
| Ubicación           | `ubicacionService`       | Pertenece a edificio; tiene oficinas, depósitos, bienes                         | `getEstructura(id)`, `getDependencias(id)`, `crearBien`, `getActivas`                                     |
| Oficina             | `oficinaService`         | Pertenece a edificio/ubicacion; tiene responsables, adscripciones, asignaciones | `getEstructura(id)`, `getDependencias(id)`, `crearResponsabilidad`, `crearAsignacion`, `crearAdscripcion` |
| Depósito            | `depositoService`        | Espacio de resguardo; dependencias                                              | `getDependencias(id)`, `getActivos`                                                                       |
| Empleado            | `empleadoService`        | Puede tener bienes asignados, adscripciones, responsabilidades                  | `getAll`, `getOne`                                                                                        |
| Bien                | `bienService`            | Ubicación actual, responsable, categoría, marca, modelo                         | `getAll`, `getOne`, `crearBien` desde ubicación                                                           |
| Asignación          | `asignacionService`      | Vínculo bien ↔ empleado con vigencia                                            | CRUD estándar                                                                                             |
| Autorización de uso | `autorizacionUsoService` | Permiso de empleado sobre bien                                                  | CRUD estándar                                                                                             |
| MovimientoBien      | `movimientoBienService`  | Historial de traslados de bien                                                  | `getAll` (filtrable por bien)                                                                             |

**Relaciones que responden las 4 preguntas:**

1. **¿Qué bienes tenemos?** → `bien` (listado con filtros).
2. **¿Dónde está cada bien?** → `ubicacion` / `edificio` / `deposito` / `oficina` asociado al bien.
3. **¿Quién tiene cada bien?** → `asignacion` (vínculo bien-empleado vigente) o responsable de oficina.
4. **¿Desde cuándo?** → fecha de asignación / fecha de movimiento / `createdAt` de la asignación.

---

## 3. Funcionalidades existentes que podemos reutilizar

- **Servicios HTTP**: `edificioService`, `ubicacionService`, `oficinaService`, `depositoService`, `empleadoService`, `bienService`, `asignacionService`, `autorizacionUsoService`, `movimientoBienService`, `empresaService`, `direccionService`.
- **Endpoints de estructura/dependencias**: `getEstructura(id)` y `getDependencias(id)` en edificio, ubicacion, oficina, direccion — evitan waterfalls.
- **TanStack Query v5**: `useCrud`, `queryClient`, `queryKeys` (convención ya establecida), `invalidateKeys` para mutaciones cruzadas.
- **Componentes base**: `DataTable`, `DataView`, `ResumenRelacionalCard`, `SectionCard`, `PageHeader`, `LoadingSpinner`, `ErrorMessage`, `SectionCard`.
- **Utilidades**: `utils/alerts.js` (SweetAlert2 toast/dialogs institucionalizados), `lib/formatters.js` (`formatDateValue`, `getEntityId`), `domain/permissions.js` (`permiso`, `ACCIONES`, `RECURSOS`).
- **Navegación**: `Sidebar` (grupos con permisos), `RootLayout`, `ProtectedLayout`, react-router lazy routes.
- **Autenticación**: `authService`, `useAuth`, `can(permiso)` para controlar acceso al nuevo modo.

---

## 4. Limitaciones actuales del backend

Desde el frontend no puedo inspeccionar modelos Sequelize directamente (no hay carpeta de modelos en este repositorio; es solo el FE). Sin embargo, inferiendo de los servicios y endpoints:

| Limitación                                                                                            | Impacto en el modo simple                                                        | Justificación                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| No hay confirmación de un endpoint único "resumen de inventario"                                      | Puede requerir 2-3 consultas (edificio → ubicación → bienes) en lugar de 1       | Documentar; si el backend no lo expone, el frontend compone las consultas con TanStack Query sin duplicar lógica. |
| No hay endpoint de "historial consolidado de bien" (movimientos + asignaciones en una cronología)     | El frontend debe fusionar `movimientoBien` + `asignacion` por fecha              | No es destructivo; es orquestación frontend.                                                                      |
| No hay búsqueda global (full-text) sobre bienes/empleados/ubicaciones                                 | Búsqueda local filtrando resultados paginados, o múltiples consultas por recurso | Aceptable para inicio; se documenta como mejora futura.                                                           |
| No se sabe si `getEstructura`/`getDependencias` incluyen bienes con responsable y fecha de asignación | Puede ser necesario enriquecer el bien con su asignación vigente por separado    | Documentar como posible mejora de backend.                                                                        |

**No se propone modificar el backend** en esta etapa salvo que se demuestre que falta una capacidad crítica (ver punto 12).

---

## 5. Limitaciones actuales del frontend

| Limitación                                                                                                                            | Impacto                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| No existe una sección "Modo simple" ni rutas para explorar por ubicación/persona/bien                                                 | Hay que crear rutas y páginas nuevas en `pages/explorer` o `pages/simple` |
| No hay búsqueda global unificada                                                                                                      | Se debe agregar un buscador en el header del nuevo modo                   |
| Las vistas actuales son tablas/formularios administrativos                                                                            | No se reutilizan directamente; se crean vistas simplificadas nuevas       |
| No existe un componente de breadcrumb de navegación por niveles                                                                       | Nuevo componente a desarrollar                                            |
| `queryKeys` usa convención `["recurso", ...]`; el modo simple puede necesitar claves compuestas (ej. `["explorar", "ubicacion", id]`) | Extender `queryKeys` sin romper lo existente                              |

---

## 6. Evaluación del sistema de diseño

El sistema de diseño (`.cline\skills\Control-Patrimonial-design\SKILL.md`) es **suficiente y obligatorio**:

- **Colores**: azul institucional `#174A6E`, fondo `#F4F6F8`, superficie `#FFFFFF`, bordes `#D6DDE4`, estados semánticos (success/warning/error).
- **Tipografía**: Inter, pesos 400/500/600, tamaños 12-26px, `tabular-nums` para códigos y fechas.
- **Espaciado**: múltiplos de 4px (4, 8, 12, 16, 24, 32, 48), control height 40px.
- **Formas**: esquinas 2-4px, **prohibido píldoras/ovalados/radios amplios**.
- **Motion**: transiciones funcionales 120-180ms, sin animaciones decorativas.
- **Voice**: español neutro, sentence case, verbos explícitos en acciones.
- **Componentes HTML de referencia**: Alert, Badge, Button, Input Field, Table (estándar/interactiva/selectable).

**Conclusión**: No se inventa sistema visual paralelo. Se reutilizan `DataTable`, `ResumenRelacionalCard`, `SectionCard`, `PageHeader`, `LoadingSpinner`, `ErrorMessage`, `utils/alerts.js` y Tailwind v4 con las clases existentes (`bg-primary`, `text-on-surface`, `border-outline`, etc.).

---

## 7. Propuesta de arquitectura frontend para el nuevo modo

### Ubicación del código

```
src/
  pages/
    simple/                          ← nueva sección aislada
      index.jsx                      ← Dashboard de entrada (3 perspectivas)
      locations/
        ListPage.jsx                 → Empresa → Edificio → Ubicación
        LocationDetailPage.jsx       → Bienes, empleados, resumen de ubicación
      people/
        EmployeeDetailPage.jsx       → Bienes asignados, desde cuándo, ubicación, autorizaciones
      assets/
        AssetDetailPage.jsx          → Bien, ubicación, responsable, fecha, historial
      components/                    → componentes exclusivos del modo simple
  lib/
    queryClient.js                   → extender queryKeys con claves del modo simple
  hooks/
    useSimpleInventory.js            → hooks orquestadores (opcional)
```

### Principios

- **Aislamiento funcional**: nuevas rutas bajo `/inventario-simple` (o `/simple`), sin tocar rutas existentes.
- **Reutilización selectiva**: servicios existentes, TanStack Query, componentes base, sistema de diseño. No se fuerza reutilización de páginas administrativas.
- **No segundo sistema**: el modo simple es una **vista de consulta y navegación** sobre los mismos recursos; no duplica lógica de escritura. Las mutaciones (si las hubiera) usarían los mismos servicios.
- **Permisos**: reutilizar `can(permiso)` de `domain/permissions` para mostrar/ocultar entradas del modo simple según recursos (VER BIEN, VER EMPLEADO, VER EDIFICIO, etc.).

### Navegación

- Nueva entrada en `Sidebar` (grupo "Inventario simple" o dentro de "Inventario") con enlaces a `/simple`.
- Breadcrumbs dinámicos: `Empresa > Edificio > Ubicación > Bien` o `Empleado > Bien`.
- Búsqueda global en la cabecera del modo simple.

---

## 8. Mapa de navegación y pantallas

```
/inventario-simple
  └─ index.jsx                      → Pantalla de entrada: 3 tarjetas de perspectiva + búsqueda global
    ├─ /ubicaciones                 → ListPage: empresas → edificios → ubicaciones (nivel navegable)
    │    └─ /ubicaciones/:id        → LocationDetailPage: bienes presentes, cantidad, empleados relacionados, resumen
    ├─ /personas                    → (opcional) listado de empleados con resumen de bienes
    │    └─ /personas/:id           → EmployeeDetailPage: bienes asignados (con fecha), ubicación de referencia, autorizaciones
    └─ /bienes                      → (opcional) listado de bienes con ubicación/responsable
         └─ /bienes/:id             → AssetDetailPage: identificación, ubicación actual, responsable, fecha, historial (movimientos+asignaciones)
```

### Pantallas detalladas

| Pantalla             | Objetivo                                            | Datos principales                                                          | Navegación de salida    |
| -------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------- |
| Entrada              | Elegir perspectiva                                  | 3 opciones (Ubicaciones, Personas, Bienes) + buscador                      | → cualquiera de las 3   |
| Lista de ubicaciones | Navegar Empresa → Edificio → Ubicación              | Árbol colapsable o lista anidada con contadores                            | → Detalle de ubicación  |
| Detalle de ubicación | Qué bienes hay, quiénes están, resumen              | Bienes, cantidad, empleados relacionados, edificio padre                   | → Bien, → Empleado      |
| Detalle de empleado  | Qué bienes tiene, desde cuándo, autorizaciones      | Bienes asignados con fecha, ubicación de referencia, autorizaciones de uso | → Bien, → Ubicación     |
| Detalle de bien      | Dónde está, quién lo tiene, desde cuándo, historial | Ubicación, responsable, fecha de asignación, cronología de movimientos     | → Ubicación, → Empleado |

---

## 9. Flujos de usuario principales

### Flujo 1: "¿Dónde están los computadores del edificio A?"

1. Usuario entra al modo simple → elige "Ubicaciones".
2. Ve lista de edificios (o empresas → edificios).
3. Selecciona edificio A → ve ubicaciones (oficinas, depósitos).
4. Entra a una ubicación → ve bienes presentes con cantidad.
5. (Opcional) Toca un bien → ve responsable y fecha.

### Flujo 2: "¿Qué bienes tiene Juan y desde cuándo?"

1. Usuario elige "Personas".
2. Busca/selecciona a Juan.
3. Ve lista de bienes asignados con fecha de asignación.
4. Ve autorizaciones de uso.
5. Toca un bien → ve ubicación actual.

### Flujo 3: "¿Dónde está el bien PAT-2026-00412 y su historial?"

1. Usuario elige "Bienes" o usa búsqueda global.
2. Busca/filtra por código PAT-...
3. Entra al detalle del bien.
4. Ve ubicación, responsable, fecha desde la que está ahí.
5. Ve historial de movimientos/asignaciones (cronología simple).

### Flujo 4: Navegación conectada sin perder contexto

- Desde un bien, click en "ver ubicación" → mantiene el bien como contexto (panel lateral o breadcrumb).
- Desde una ubicación, click en un empleado relacionado → lleva al detalle del empleado con la ubicación como origen.

---

## 10. Estrategia de consultas y mutaciones con TanStack Query v5

### Query keys (extender `src/lib/queryClient.js` sin romper lo existente)

```js
// Ejemplo de nuevas claves (aditivas)
queryKeys.all("simple"); // ["simple"]
queryKeys.list("simple", "ubicaciones"); // ["simple", "ubicaciones"]
queryKeys.detail("simple", "ubicacion", id); // ["simple", "ubicacion", "detail", id]
queryKeys.detail("simple", "empleado", id);
queryKeys.detail("simple", "bien", id);
queryKeys.custom("simple", "historial", id); // ["simple", "historial", id]
```

### Consultas por pantalla (evitar waterfalls)

| Pantalla          | Queries                                                                                                                 | Estrategia                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Entrada           | 1 búsqueda global (opcional, `enabled` al escribir)                                                                     | Debounce + caché                                        |
| Lista ubicaciones | `edificioService.getAll()` + `ubicacionService.getAll()` (o `getDependencias` por edificio)                             | Paralelas, `staleTime` 5-10 min (datos quasi-estáticos) |
| Detalle ubicación | `ubicacionService.getOne(id)` + `getEstructura(id)` (bienes + empleados anidados)                                       | 1-2 consultas; `getEstructura` evita waterfall          |
| Detalle empleado  | `empleadoService.getOne(id)` + `asignacionService.getAll({empleadoId})` + `autorizacionUsoService.getAll({empleadoId})` | Paralelas; `staleTime` 2 min                            |
| Detalle bien      | `bienService.getOne(id)` + `movimientoBienService.getAll({bienId})` + asignación vigente                                | Paralelas; historial ordenado por fecha en frontend     |

### Reglas de rendimiento

- **No fetches redundantes**: misma `queryKey` = deduplicación automática de TanStack Query.
- **No inventarios completos cuando basta un subconjunto**: filtrar por edificio/ubicacion/empleado en el backend (params) en lugar de descargar todo y filtrar en frontend.
- **Invalidación correcta**: si el modo simple permite asignar/desasignar (mutación), invalidar `queryKeys.all("simple")` y las claves específicas de bien/empleado/ubicacion afectados.
- **Caché sin datos desactualizados**: `staleTime` 2 min para operativos (bienes, asignaciones), 5-10 min para catálogos (edificios, ubicaciones).
- **No sessionStorage**: confiar exclusivamente en TanStack Query.
- **Evitar waterfalls**: usar `getEstructura`/`getDependencias` que devuelven relaciones anidadas; lanzar consultas independientes en paralelo con `Promise.all` o useQueries.

### Mutaciones

Si el modo simple permite operaciones de escritura (ej. asignar bien a empleado), reutilizar `asignacionService.create` + `useCrud` con `invalidateKeys: ["bien", "empleado", "simple"]`. Si es solo consulta, no hay mutaciones.

---

## 11. Componentes reutilizables que sería conveniente desarrollar

Nuevos componentes en `src/pages/simple/components/` (sin tocar los existentes):

| Componente                | Propósito                                                                                | Se basa en                                      |
| ------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `SimpleBreadcrumb.jsx`    | Navegación por niveles con enlaces clickeables                                           | `PageHeader`, `Link` de react-router            |
| `LevelNavigator.jsx`      | Navegación Empresa → Edificio → Ubicación (árbol o pasos)                                | Tailwind + `DataTable` o lista simple           |
| `AssetSummaryCard.jsx`    | Resumen visual de un bien: ubicación, responsable, fecha                                 | `ResumenRelacionalCard`, `DataView`             |
| `EmployeeAssetsPanel.jsx` | Bienes de un empleado con fechas y autorizaciones                                        | `DataTable`, `SectionCard`                      |
| `LocationAssetsPanel.jsx` | Bienes de una ubicación con contadores                                                   | `DataTable`, `ResumenRelationalCard`            |
| `HistoryTimeline.jsx`     | Cronología simple de movimientos y asignaciones de un bien                               | Lista ordenada por fecha, badges de estado      |
| `GlobalSearchSimple.jsx`  | Búsqueda global sobre bienes/empleados/ubicaciones                                       | Input + debounce, resultados con enlace directo |
| `EmptyStateSimple.jsx`    | Estado vacío con CTA claro (registrar bien, quitar filtros)                              | Tailwind + `ErrorMessage` estilos               |
| `SimpleLayout.jsx`        | Layout del modo simple (header con búsqueda, contenido, sin sidebar completo o variante) | `Navbar`, Tailwind                              |

Todos con Tailwind v4, clases del sistema de diseño (`border-outline`, `bg-surface`, `text-on-surface`, `rounded` 2-4px, `text-xs`/`text-sm`), loading con `LoadingSpinner`, errores con `ErrorMessage`, feedback con `utils/alerts.js`.

---

## 12. Cambios necesarios en backend, si los hubiera

**Análisis inicial: NO se requieren cambios destructivos ni nuevos endpoints obligatorios para el MVP de consulta.**

Todo lo necesario para responder las 4 preguntas puede obtenerse con los endpoints existentes:

- `GET /edificio`, `GET /ubicacion`, `GET /oficina`, `GET /deposito` (listado y detalle).
- `GET /edificio/:id/estructura`, `GET /ubicacion/:id/estructura`, `GET /oficina/:id/dependencias` (relaciones anidadas).
- `GET /empleado`, `GET /bien`, `GET /asignacion`, `GET /autorizacionuso`, `GET /movimiento-bien`.

**Posibles mejoras de backend (opcionales, a documentar si se necesitan):**

1. Endpoint `GET /inventario-simple/resumen` que devuelva empresa→edificio→ubicación→bienes en una sola respuesta (evitaría 2-3 consultas).
2. Endpoint `GET /bien/:id/historial` que fusione movimientos y asignaciones en una cronología (evitaría fusionar en frontend).
3. Búsqueda global `GET /buscar?q=...` sobre bienes, empleados y ubicaciones.

**Recomendación**: empezar sin cambios de backend. Si en pruebas se detectan waterfalls o múltiples consultas encadenadas, se documenta y se solicita el endpoint específico. Nunca modificar modelos ni relaciones existentes.

---

## 13. Plan de implementación por etapas

### Etapa 1 — Fundación y rutas (semana 1)

- [ ] Crear carpeta `src/pages/simple/` y `src/pages/simple/components/`.
- [ ] Extender `src/lib/queryClient.js` con `queryKeys` del modo simple (aditivo).
- [ ] Crear rutas en `src/router.jsx` bajo `/inventario-simple` (lazy load).
- [ ] Agregar entrada en `Sidebar` con permisos.
- **Impacto**: cero sobre el sistema actual (aditivo).

### Etapa 2 — Pantalla de entrada y navegación por ubicaciones (semana 1-2)

- [ ] `index.jsx`: 3 perspectivas + búsqueda global.
- [ ] `locations/ListPage.jsx`: lista de edificios/ubicaciones con contadores.
- [ ] `locations/LocationDetailPage.jsx`: bienes, empleados, resumen de ubicación usando `getEstructura`.
- [ ] `SimpleBreadcrumb.jsx`, `LevelNavigator.jsx`.
- **Impacto**: nuevo flujo de consulta, sin tocar vistas existentes.

### Etapa 3 — Perspectivas personas y bienes (semana 2-3)

- [ ] `people/EmployeeDetailPage.jsx`: bienes asignados con fecha, ubicación, autorizaciones.
- [ ] `assets/AssetDetailPage.jsx`: bien, ubicación, responsable, fecha, historial.
- [ ] `HistoryTimeline.jsx`: cronología simple.
- **Impacto**: completar las 4 preguntas del negocio.

### Etapa 4 — Optimización y pulido (semana 3-4)

- [ ] Revisar waterfalls en Network; consolidar consultas con `getEstructura`/`getDependencias`.
- [ ] Ajustar `staleTime` por tipo de dato.
- [ ] Empty states, skeletons, tooltips, feedback de operaciones.
- [ ] Pruebas de navegación entre pantallas sin pérdida de contexto.
- **Impacto**: rendimiento y UX.

### Etapa 5 — Revisión y aprobación (semana 4)

- [ ] Validar con usuario que responde las 4 preguntas sin conocer el modelo.
- [ ] Revisar build y lint.
- [ ] Entregar para aprobación de despliegue.

---

## Criterio de éxito (a validar tras implementación, no ahora)

Una persona sin conocimientos técnicos debe poder, en el modo simple:

1. Ver qué bienes hay (listado por ubicación/bien).
2. Saber dónde está cada bien (edificio > ubicación).
3. Saber quién tiene cada bien (empleado responsable / asignación vigente).
4. Saber desde cuándo (fecha de asignación / movimiento).
5. Ver el historial (movimientos y asignaciones en cronología).

Todo sin entender modelos, relaciones ni conceptos internos del backend.

---

**Estado actual**: Pendiente de su aprobación para comenzar la implementación. ¿Le parece adecuada esta propuesta y desea que proceda con la Etapa 1?
