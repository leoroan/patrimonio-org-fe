## Propuesta definitiva – Modo simple de inventario

_(Sin escribir código nuevo. Sólo análisis, decisiones de arquitectura y definiciones visuales que servirán de base para la implementación.)_

---

### 1. Arquitectura – Cómo se integra el modo simple con el frontend actual

| Capa                                 | Qué ya existe                                                                                                                                                                                                                                                                                                                                                                                       | Qué hace el modo simple                                                                                                                                                                                                                                                                                       | Comentario                                                                                                                                 |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Rutas**                            | `src/pages/inventario/*`, `src/pages/organizacion/*`, `src/pages/trazabilidad/*`                                                                                                                                                                                                                                                                                                                    | Nueva sección aislada `src/pages/simple/` (index, locations, people, assets) con rutas `/inventario-simple`, `/inventario-simple/ubicaciones`, `/inventario-simple/personas/:id`, `/inventario-simple/bienes/:id`.                                                                                            | Se añaden sólo rutas de **lectura**; las vistas CRUD existentes (`/inventario/operaciones`, `/trazabilidad/*`) siguen sin cambios.         |
| **Query‑Client (TanStack Query v5)** | `queryKeys` ya siguen la convención `["recurso"]`, `["recurso","list"]`, `["recurso","detail",id]`. Fábrica `createCrudService` genera `getAll`, `getOne`, `create`, `update`, `remove`…                                                                                                                                                                                                            | Los queries del modo simple re‑usan esas keys (`["bien"]`, `["asignacion"]`, `["autorizacionuso"]`, `["movimientoBien"]`, `["ubicacion"]`, `["edificio"]`). Invalidación se hace con `queryClient.invalidateQueries` tras cualquier mutación en el modo admin (por ejemplo, al crear/activar una asignación). | No se crea una caché paralela con `sessionStorage`.                                                                                        |
| **Servicios (backend)**              | - `edificioService.getEstructura(id)` / `getDependencias(id)` <br> - `ubicacionService.getActivas(id)` / `crearBien` <br> - `bienService.getAll`, `getOne` <br> - `asignacionService.getAll` (filtrable por empleado/fecha) <br> - `autorizacionUsoService.getAll` (filtrable por bien/activa) <br> - `movimientoBienService.getAll` (filtrable por bien) <br> - `empleadoService.getAll`, `getOne` | El modo simple invoca **únicamente** estos métodos. No se llama a endpoints nuevos; si algún método falta, sedocumenta como “brecha de backend” y se pide una extensión mínima (ver sección 4‑Brechas).                                                                                                       | Se evita traer “cientos de miles de registros”: cada servicio acepta `reqOptions` con paginación y filtros (`page`, `pageSize`, `filter`). |
| **Hooks existentes**                 | `useEdificio`, `useUbicacion`, `useBien`, `useAsignacion`, `useAutorizacionUso`, `useMovimientoBien` (ver `src/hooks/*`).                                                                                                                                                                                                                                                                           | El modo simple los importa y los usa tal cual. Ejemplo: `const { data: ubicaciones } = useUbicacion(edificioId)` devuelve `ubicacionService.getActivas`.                                                                                                                                                      | Los hooks ya incorporan skeletons, loading, error y paginación; el modo simple hereda ese comportamiento.                                  |
| **Dominio y validadores**            | `patrimonioConstants.js` (claves `bien`, `asignacion`, `autorizacionuso`, `movimientoBien`, `empleado`, `ubicacion`, `edificio`, `oficina`, `deposito`). <br> `patrimonioValidators.tieneUnicoDestinatario` (regla XOR de destinatario).                                                                                                                                                            | El modo simple **no replica** la lógica XOR; sólo muestra el resultado que el backend ya devuelve. Si la regla falla, se muestra el mensaje de error del servicio.                                                                                                                                            | Cumple el principio “no dupliques reglas de negocio”.                                                                                      |

> **Resumen:** El modo simple es una capa de presentación que llama a los mismos servicios y hooks que ya usan las vistas administrativas. No hay nuevo controlador, ni nuevas tablas de base de datos, ni nueva lógica de dominio.

---

### 2. Reutilización de servicios, endpoints y métodos

| Necesidad del modo simple             | Servicio / Endpoint existente                             | Parámetros típicos                | Respuesta (estructura mínima)                                                                          |
| ------------------------------------- | --------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Listado de edificios / empresa**    | `edificioService.getEstructura(empresaId)`                | `empresaId` (opcional)            | `{ edificios: [...], dependencias: { ubicaciones, oficinas, depósitos } }`                             |
| **Ubicaciones de un edificio**        | `ubicacionService.getActivas(edificioId)`                 | `edificioId`                      | `[{ id, nombre, tipo, bienCount, responsable }]`                                                       |
| **Bienes en una ubicación**           | `bienService.getAll({ ubicacionId, ...filtros })`         | `ubicacionId`, `page`, `pageSize` | `[{ id, nombre, categoria, estado, asignacionActiva?, autorizacionUsa? }]`                             |
| **Asignación vigente de un bien**     | `asignacionService.getAll({ bienId, estado: "activa" })`  | `bienId`                          | `[{ id, empleadoId, fechaInicio, fechaFin, responsableNombre }]`                                       |
| **Responsable (empleado) de un bien** | `empleadoService.getOne(empleadoId)`                      | `empleadoId`                      | `{ id, nombre, cargo, direccion, oficina }`                                                            |
| **Autorizaciones de uso de un bien**  | `autorizacionUsoService.getAll({ bienId, activa: true })` | `bienId`                          | `[{ id, empleadoId, fechaOtorgamiento, observaciones, activa }]`                                       |
| **Historial de movimientos**          | `movimientoBienService.getAll({ bienId })`                | `bienId`                          | `[{ id, fecha, tipo, descripcion, usuario }]`                                                          |
| **Búsqueda global**                   | `GET /buscar?q=` (definido en el routing)                 | cadena de texto                   | `{ bienes: [...], empleados: [...], ubicaciones: [...] }` (cada ítem trae sólo los campos esenciales). |

> **Nota:** Todos los endpoints ya devuelven solo los campos necesarios para la pantalla; no es necesario traer “todo” y filtrar después.

---

### 3. Brechas – Qué falta o requiere corrección puntual

| Brecha                                                           | Naturaleza                                                                                                                                                         | Propuesta mínima                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Endpoint “resumen empresa → edificio → ubicación → bienes”**   | No existe un solo endpoint que devuelva la árbol completo en una llamada. El plan original sugería `GET /inventario-simple/resumen` pero aún no está implementado. | **Frente:** el frontend puede componer 2‑3 llamadas (`edificio → ubicaciones → bienes`) usando TanStack Query en paralelo; el costo es aceptable porque cada llamada trae paginación y filtros. <br>**Backend:** si se considera crítico, se puede añadir un nuevo método `empresaService.getResumenInventario(id)` que devuelva el árbol plano; eso no toca modelos existentes. |
| **Historial consolidado “movimientos + asignaciones” por fecha** | No hay endpoint que mezcle ambos tipos; el plan señala que el frontend debe fusionarlos.                                                                           | **Frente:** crear un hook `useHistorialBien(id)` que ejecute `useMovimientoBien` y `useAsignacion` y devuelva un array ordenado por `fecha`. <br>**Backend:** opcional: añadir un endpoint `GET /bien/:id/historial-consolidado` si la fusión se vuelve costosa.                                                                                                                 |
| **Filtro “bienes sin asignación”**                               | No hay servicio dedicado; hay que filtrar en el frontend usando `asignacionService.getAll({ bienId, estado: null })`.                                              | **Frente:** exponer en la UI un badge “Sin asignación” usando la lógica existente.                                                                                                                                                                                                                                                                                               |
| **Validación XOR de destinatario**                               | Ya está en `patrimonioValidators.tieneUnicoDestinatario`; el modo simple sólo lo muestra, no lo implementa.                                                        | Sin acción necesaria.                                                                                                                                                                                                                                                                                                                                                            |

> **Conclusión:** Las únicas brechas que requerirían trabajo nuevo son la posible creación de un endpoint de “resumen” y, opcionalmente, un endpoint de historial consolidado. Ambas son **extensiones mínimas** que no tocan la lógica existente.

---

### 4. Navegación – Cómo se conectan Ubicaciones, Personas y Bienes

```
                     +----------------------+
                     |   /inventario-simple |
                     +----------+-----------+
                                |
          +------------------+-------------------+
          |                |                   |
   +------v------+   +-----v-----+     +-----v-----+
   |  Index      |   |Locations  |     |People     |
   | (3 tarjetas)        | (lista)   | (lista)   |
   +------------+      +-----------+     +-----------+
          |                  |               |
          |                  |               |
   +------v-----+   +-----v------+   +-----v------+
   | Search global (q)        |               |
   +--------------------------+               |
                                      +-----v------+
                                      | Asset detail|
                                      | (bien/:id)  |
                                      +-------------+
```

**Flujo detallado**

1. **Index** – tres tarjetas grandes (Ubicaciones, Personas, Bienes) + input de búsqueda global.
2. **Desde Index → Locations** – navega a `/inventario-simple/ubicaciones`.
   - `LocationListPage` muestra: Empresa → Edificio → Ubicación (árbol).
   - Cada ubicación tiene un contador “bienes”.
3. **Desde LocationList → LocationDetail** – `/inventario-simple/ubicaciones/:id`.
   - `LocationDetailPage` usa `useUbicacion` y `useEdificio`; muestra:
     - Datos de la ubicación (nombre, tipo, edificio).
     - Lista de bienes presentes (tabla simple, solo id, nombre, responsable, fecha).
     - Relacionados: empleados con asignación vigente, autorizaciones activas.
4. **Desde Index → People** – `/inventario-simple/personas`.
   - `EmployeeListPage` lista empleados con badge “bienes asignados”.
5. **Desde People → EmployeeDetail** – `/inventario-simple/personas/:id`.
   - `EmployeeDetailPage` muestra: bienes asignados (con `fechaInicio`, `fechaFin`), ubicación de referencia (oficina/depósito), autorizaciones de uso.
6. **Desde Index → Assets** – `/inventario-simple/bienes`.
   - `AssetListPage` lista bienes con sus datos esenciales (ubicación, responsable, estado).
7. **Desde Assets → AssetDetail** – `/inventario-simple/bienes/:id`.
   - `AssetDetailPage` (llamada “ficha 360°”) muestra:
     - Identificación (código, marca, modelo).
     - Ubicación actual (badge “Sede / Oficina / Depósito”).
     - Responsable actual (empleado + fecha).
     - Autorizaciones de uso (badges con observaciones).
     - Historial cronológico (movimientos + asignaciones) – fusionado por el hook `useHistorialBien`.
8. **Nivel navigator** – en cada detalle aparece un **SimpleBreadcrumb** que permite volver al nivel anterior (ej. “Ubicación → Edificio → Empresa”) y un **LevelNavigator** que sugiere el siguiente paso (ver bien, ver responsable, etc.).

**Regla de “no árbol permanente”** – los sub‑menús se revelan bajo demanda (al hacer clic en una fila o tarjeta), nunca se despliega todo el árbol al cargar la página.

---

### 5. Diseño visual – Wireframes conceptuales (minimalista, sistema institucional)

> **Base:** `design.md` / `SKILL.md` (tono institucional, tipografía serif/ sans‑serif, paleta corporativa, espaciado 4‑punto, uso de `DataTable` y `SectionCard`).

| Pantalla                      | Estructura visual (esquema)                                                                                                                                                                                                                                                                                              | Comentario                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Index (simple)**            | • 3 tarjetas grandes (Ubicaciones / Personas / Bienes) con icono y número total.<br>• Input de búsqueda global centrado arriba.<br>• Footer con vínculo “Modo administrativo”.                                                                                                                                           | Tarjetas con `bg‑surface` y borde sutil; texto en mayúscula sentence‑case (`Ver ubicaciones`). |
| **LocationList**              | • Lista horizontal de “Empresa → Edificio → Ubicación”.<br>• Cada renglón muestra nombre y contador de bienes (ej. “Sede Central – 42 bienes”).<br>• Sin tarjetas llenas de información, sólo el dato esencial.                                                                                                          | Usar `DataTable` con columnas reducidas (Nombre, Tipo, Bienes).                                |
| **LocationDetail**            | • Encabezado: nombre ubicación + breadcrumb.<br>• Dos columnas: <br> – Izquierda: tabla de bienes (páginada, filas mínimas: id, nombre, responsable, estado).<br> – Derecha: resumen rápido: “Responsable: …”, “Autorizaciones activas: X”.<br>• Skeleton mientras se cargan los datos.                                  | El diseño “tarjeta‑ligera”: cada bien es una fila simple, no un _card_ con foto.               |
| **EmployeeList**              | • Lista de empleados con avatar, nombre y badge “N bienes asignados”.<br>• Sin descripción larga.                                                                                                                                                                                                                        | Igual que ubicación, datos esenciales.                                                         |
| **EmployeeDetail**            | • Header: nombre empleado + breadcrumb.<br>• Sección “Bienes asignados”: tabla con columnas “Bien”, “Fecha asignación”, “Ubicación actual”, “Autorización”.<br>• Skeleton y estado “sin datos”.                                                                                                                          | Las autorizaciones aparecen como badges pequeñas (`Autorización uso`).                         |
| **AssetList**                 | • Cuadrícula de “tarjetas miniatura” de bienes (solo título + ubicación + responsable).<br>• Paginación invisible (scrol‑infinito o botón “Siguiente”).                                                                                                                                                                  | Evitar llenar la pantalla de tarjetas completas; usar espacio en blanco.                       |
| **AssetDetail (ficha 360°)**  | • Encabezado: datos del bien (código, marca, modelo).<br>• Tres bloques horizontales apilados en móvil: <br> 1️⃣ **Ubicación** – badge + texto “Sede Central”.<br> 2️⃣ **Responsable** – nombre empleado + fecha.<br> 3️⃣ **Autorizaciones** – lista de badges.<br>• Abajo: **Historial cronológico** – lista simple (fecha | tipo                                                                                           | descripción).<br>• Skeleton en cada bloque mientras se carga. | No usar _modals_ extensos; todo en la misma página, scroll largo pero liviano. |
| **GlobalSearchSimple**        | • Input destacado en la parte superior de cualquier pantalla.<br>• Resultados en dropdown con tres grupos (Bienes, Empleados, Ubicaciones) y enlace directo.                                                                                                                                                             | Debounce 300 ms; cada resultado trae sólo `id` y `nombre`.                                     |
| **Skeletons / Empty / Error** | • `Skeleton` idéntico al diseño real (filas de tabla, tarjetas).<br>• `EmptyState` con ilustración lineal y texto “No hay bienes asignados – agregá uno desde el modo administrativo”.<br>• `ErrorMessage` con botón “Reintentar”.                                                                                       | Todos estilos del sistema design (color primary, texto on‑primary).                            |

**Colores y tipografía** (extraídos del `SKILL.md`):

- Paleta institucional: `#0A3D62` (primary), `#F2F4F5` (surface), `#212529` (texto).
- Fuente: “Inter” (sans) para cuerpo, “Merriweather” (serif) para títulos (opcional, mantener coherencia con el resto).
- Espaciado: `4px` / `8px` / `16px`; márgenes consistentes entre secciones.
- Botones: `border-radius 4px`, `font-size sm`, etiqueta en verbos (`Ver`, `Filtrar`, `Limpiar`).

---

### 6. Datos que se muestran en cada pantalla (fuente de cada campo)

| Pantalla               | Campo                                             | Servicio / Hook                                              | Comentario                                             |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
| **Index**              | Total de ubicaciones, personas, bienes            | `useContadores` (calculado a partir de los lists)            | Solo números, no detalles.                             |
| **LocationList**       | Empleado, edificio, ubicación, contador de bienes | `useUbicacion`, `useEdificio`                                | Datos provenientes de `edificioService.getEstructura`. |
| **LocationDetail**     | Lista de bienes (id, nombre, responsable, estado) | `useBien` + `useAsignacion` (filtered `bienId`)              | `bien.ubicacionId` → `useUbicacion`.                   |
|                        | Empleado con asignación vigente                   | `useAsignacion` (estado “activa”)                            | Muestra nombre y fecha.                                |
|                        | Autorizaciones activas                            | `useAutorizacionUso` (bienId, activa)                        | Badges cortas.                                         |
| **EmployeeList**       | Empleado, badge “N bienes”                        | `useEmpleado` (getAll)                                       | Contador vía `asignacionService.getAll({empleadoId})`. |
| **EmployeeDetail**     | Bienes asignados (tabla)                          | `useAsignacion` (empleadoId)                                 | Incluye `fechaInicio`, `fechaFin`.                     |
|                        | Ubicación de referencia (oficina/depósito)        | `useResponsabilidadOficina` (empleadoId)                     | Muestra nombre y badge.                                |
|                        | Autorizaciones otorgadas al empleado              | `useAutorizacionUso` (empleadoId)                            | Lista de badges.                                       |
| **AssetList**          | Bienes con thumbnail de datos esenciales          | `useBien` (getAll, pagination)                               | Cada ítem: código, nombre, ubicación, responsable.     |
| **AssetDetail**        | Identificación (código, marca, modelo)            | `useBien` (getOne)                                           | Viene del dominio.                                     |
|                        | Ubicación actual                                  | `bien.ubicacionId` → `useUbicacion`                          | Badge con tipo (Sede/Oficina/Depósito).                |
|                        | Responsable actual                                | `bien.asignacionActiva?.empleado` → `useEmpleado`            | Nombre + fecha asignación.                             |
|                        | Autorizaciones de uso                             | `useAutorizacionUso` (bienId, activa)                        | Badges con observaciones.                              |
|                        | Historial cronológico                             | `useHistorialBien` (fusiona `movimientoBien` + `asignacion`) | Ordenado por `fecha`.                                  |
| **GlobalSearchSimple** | Resultados con tipo y enlace                      | `GET /buscar?q=`                                             | Devuelve mínimo `id` + `nombre`.                       |

---

### 7. Crecimiento operativo – Cómo se integrarían futuras operaciones (sin implementar ahora)

| Operación futura                    | Servicio / método existente que la sostendría                                                                  | Ubicación contextual donde aparecería                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Asignar un bien a un empleado**   | `asignacionService.crear({ bienId, empleadoId, fechaInicio, observaciones })`                                  | Desde `AssetDetailPage` o `EmployeeDetailPage` (botón “Asignar” visible según permiso `CREAR` sobre `asignacion`). |
| **Cambiar ubicación de un bien**    | `ubicacionService.crearBien({ bienId, nuevaUbicacionId })` o `bienService.actualizar({ bienId, ubicacionId })` | Desde `AssetDetailPage` (selector de ubicación).                                                                   |
| **Finalizar una asignación**        | `asignacionService.desactivar({ asignacionId })`                                                               | Desde `EmployeeAssetsPanel` (botón “Finalizar asignación”).                                                        |
| **Gestionar autorizaciones de uso** | `autorizacionUsoService.crear`, `activar`, `desactivar`                                                        | Desde `AssetDetailPage` o `EmployeeDetailPage` (según permisos).                                                   |
| **Registrar un movimiento de bien** | `movimientoBienService.crear({ bienId, tipo, descripcion, usuario })`                                          | Sólo lectura en modo simple; en modo admin aparecería en el panel de trazabilidad.                                 |

> **Principio:** cada operación reusa el **mismo servicio** que ya usa el modo admin; no se crea nueva lógica de negocio. El modo simple sólo decidirá _mostrar_ el botón cuando el usuario tenga el permiso correspondiente (`can(permiso(CREAR, RECURSOS.ASIGNACION))`, etc.).

---

### 8. Etapas de implementación (ordenadas, pequeñas)

| Etapa                                       | Objetivo principal                                                                        | Tareas clave (sin código todavía)                                                                                                                                                                                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **E 1 – Estructura básica**                 | Poner en pie la sección `/inventario-simple` y la navegación entre las tres perspectivas. | • Crear carpetas `src/pages/simple/` y rutas `router.jsx`. <br>• Implementar `IndexSimplePage` con 3 tarjetas + input global. <br>• Crear `LocationListPage`, `EmployeeListPage`, `AssetListPage` que consumen los servicios listados. <br>• Añadir `SimpleBreadcrumb` y `LevelNavigator`. |
| **E 2 – Detail de ubicación**               | Mostrar bienes y responsables de una ubicación.                                           | • `LocationDetailPage` con `useUbicacion` + tabla de bienes. <br>• Skeletons y empty states. <br>• Validación de permisos de vista.                                                                                                                                                        |
| **E 3 – Detail de empleado**                | Mostrar bienes asignados, ubicación de referencia, autorizaciones.                        | • `EmployeeDetailPage` con `useEmpleado`, `useAsignacion`, `useAutorizacionUso`. <br>• Badges de autorización.                                                                                                                                                                             |
| **E 4 – Detail de bien (ficha 360°)**       | Mostrar ubicación, responsable, autorizaciones y historial consolidado.                   | • `AssetDetailPage` con `useBien`, `useHistorialBien` (fusiona movimientos + asignaciones). <br>• Historial en lista simple, sin fusionar en backend.                                                                                                                                      |
| **E 5 – Búsqueda global**                   | Input de búsqueda que funciona en toda la sección.                                        | • `GlobalSearchSimple` con debounce y resultados agrupados.                                                                                                                                                                                                                                |
| **E 6 – Estados de carga, vacíos, errores** | Aplicar skeletons, empty y mensajes de error coherentes.                                  | • Re‑usar componentes `LoadingSpinner`, `ErrorMessage`, `EmptyState` del diseño institucional.                                                                                                                                                                                             |
| **E 7 – Validación de permisos**            | Mostrar/ocultar botones de operaciones futuras según rol.                                 | • Integrar `can(permiso(...))` de `src/domain/permissions`.                                                                                                                                                                                                                                |

> **Orden:** Cada etapa depende únicamente de los servicios ya existentes; no es necesario esperar a que el backend cree nuevos endpoints, salvo los dos brechas opcionales (resumen y historial consolidado) que pueden postergarse o implementarse como “extensión mínima” después de la E 4.

---

## 📌 Punto de aprobación

Con esta propuesta quedaría definido:

1. **Arquitectura** – modo simple es una capa de presentación que reutiliza 100 % los servicios, hooks y query‑keys del sistema admin.
2. **Reutilización** – endpoints y métodos exactos ya listados (edificio → estructura, ubicación → activas, bien → getAll/One, asignación, autorización, movimiento).
3. **Brechas** – únicamente dos posibles extensiones de backend (resumen empresa‑edificio‑ubicación‑bien y historial consolidado), documentadas como “mejora opcional”.
4. **Navegación** – progresiva, con breadcrumb y level navigator, sin árbol permanente.
5. **Diseño visual** – wireframes minimalistas, adheridos al `design.md` / `SKILL.md` (paleta, tipografía, skeletons, empty/error).
6. **Datos por pantalla** – campos exactos y fuentes claras.
7. **Crecimiento** – operaciones futuras reutilizan los mismos servicios; se señalan los permisos y dónde aparecerían.
8. **Etapas** – 7 hitos ordenados que pueden ejecutarse de forma incremental sin afectar vistas admin existentes.

**Siguiente paso:** el equipo valida que los servicios y endpoints listados son los correctos y que no hay impedimentos para consumirlos desde el nuevo `src/pages/simple/`. Una vez aprobado, se pasará a la **Etapa E 1** (estructura básica).

---

_Fin de la propuesta. No se ha escrito código nuevo; únicamente se han descrito las decisiones de arquitectura, los componentes visuales y el camino de implementación basado en el código existente._
