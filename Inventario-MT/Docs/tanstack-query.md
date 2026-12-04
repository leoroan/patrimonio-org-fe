# Caché de servidor con TanStack Query

Este documento describe la decisión arquitectónica, la implementación actual y la guía de uso de `@tanstack/react-query` en `Inventario-MT`.

---

## 1. Decisión Arquitectónica (ADR)

### Contexto y problema
Anteriormente, el frontend gestionaba el caché de respuestas HTTP en `sessionStorage` mediante `src/lib/sessionCache.js` con un TTL fijo de 5 minutos y evicción por cuota (`MAX_ENTRIES = 120`).

Ese enfoque presentaba limitaciones estructurales importantes para una aplicación de inventario y patrimonio:
- **Serialización síncrona y cuota limitada**: `JSON.stringify`/`JSON.parse` en el hilo principal y límite aproximado de 5 MB en `sessionStorage`.
- **Sin deduplicación de requests en vuelo**: si dos componentes o selectores montaban simultáneamente el mismo catálogo (por ejemplo, `empleados`, `ubicaciones` o `categorias`), se disparaban múltiples peticiones idénticas.
- **Invalidación manual y acoplada**: las mutaciones debían invalidar claves manualmente y no existía revalidación reactiva en segundo plano para otros componentes montados.
- **Estado de servidor mezclado con estado local**: `useCrud` y hooks específicos (`useUsuario`, `BienDetallePage`) duplicaban `useState` para `loading`, `error`, cancelaciones y sincronización de datos.
- **Riesgo de datos obsoletos entre sesiones**: había que recordar limpiar `sessionStorage` al cerrar sesión para evitar fugas entre usuarios.

### Decisión
Adoptar **`@tanstack/react-query` (v5)** como capa estándar de gestión de estado de servidor (server state) en memoria, reemplazando por completo `sessionCache.js` y preservando la API pública de `useCrud` y `useResourceExtras`.

### Tradeoffs
- **A favor**:
  - Caché en memoria rápida, sin serialización JSON ni límites de cuota de `sessionStorage`.
  - Deduplicación automática de peticiones concurrentes con la misma `queryKey`.
  - Invalidación jerárquica declarativa (`queryKeys.all(resource)`) que revalida automáticamente todas las vistas activas del recurso.
  - Cancelación automática mediante `AbortSignal` y reintentos inteligentes (sin reintentar errores `4xx`).
  - Devtools oficiales en desarrollo (`@tanstack/react-query-devtools`) para inspeccionar queries, tiempos y estados.
- **En contra / Consideraciones**:
  - La caché vive en memoria: al recargar la página con F5 se vuelve a consultar al backend (comportamiento deseado para datos patrimoniales que cambian con frecuencia).
  - Agrega una dependencia de runtime (~13 kB min+gzip), compensada por la eliminación de `sessionCache.js` y boilerplate de estado asíncrono.

---

## 2. Cómo está implementado actualmente

### 2.1 Cliente y fábrica de keys (`src/lib/queryClient.js`)
Se exporta un singleton `queryClient` con la configuración por defecto:

| Opción | Valor | Motivo |
| --- | --- | --- |
| `staleTime` | `2 minutos` (`1000 * 60 * 2`) | Evita refetches innecesarios al navegar entre vistas administrativas manteniendo frescura razonable. |
| `gcTime` | `10 minutos` (`1000 * 60 * 10`) | Conserva datos inactivos en memoria para volver a pantallas previas de forma instantánea. |
| `refetchOnWindowFocus` | `false` | Evita recargas sorpresivas al cambiar de pestaña mientras el usuario edita formularios. |
| `retry` (queries) | `0` en `4xx`, hasta `1` en red/`5xx` | No insiste ante errores de validación, permisos (`401`/`403`) o recurso inexistente (`404`). |
| `retry` (mutations) | `false` | Evita duplicar operaciones de escritura no idempotentes. |

#### Convención de `queryKeys`
Todas las claves se construyen desde `queryKeys` en `src/lib/queryClient.js`:

```js
queryKeys.all("bien")                                  // ["bien"]
queryKeys.lists("bien")                                // ["bien", "list"]
queryKeys.list("bien", { page: 1 }, "getAll")          // ["bien", "list", "getAll", { page: 1 }]
queryKeys.details("bien")                              // ["bien", "detail"]
queryKeys.detail("bien", 42)                           // ["bien", "detail", "42"]
queryKeys.custom("bien", "insumos-compatibles", "42")  // ["bien", "custom", "insumos-compatibles", "42"]
queryKeys.perfil()                                     // ["usuario", "perfil"]
```

Gracias a esta estructura jerárquica, invalidar `queryKeys.all("bien")` invalida automáticamente todas las listas, detalles y queries personalizadas asociadas al recurso `"bien"`.

### 2.2 Provider y Devtools (`src/main.jsx`)
`<QueryClientProvider client={queryClient}>` envuelve a `<RouterProvider router={router} />`.
En desarrollo (`import.meta.env.DEV`), se renderiza `<ReactQueryDevtools initialIsOpen={false} />`.

### 2.3 Limpieza de caché en Logout (`src/router.jsx`)
En `logoutAction`, se ejecuta `queryClient.clear()` dentro de un bloque `finally` para garantizar que ningún dato cacheado sobreviva entre sesiones de distintos usuarios, incluso si la petición de logout al backend falla.

### 2.4 Integración en `useCrud` y `useResourceExtras` (`src/hooks/useCrud.js`)
- `useCrud` utiliza `useQuery` y `useQueryClient` manteniendo **100% de compatibilidad** con los 36 hooks de dominio y todas las páginas existentes.
- `fetchAll(params, { force })` usa `queryClient.fetchQuery` con `queryKeys.list(...)`; si `force: true`, fuerza `staleTime: 0`.
- `fetchOne(id, { force })` usa `queryClient.fetchQuery` con `queryKeys.detail(...)`.
- Todas las mutaciones (`create`, `update`, `remove`, `restaurar`, `mutateItemWith`, `appendCreatedWith`) invocan automáticamente `invalidateCache()`, que invalida `queryKeys.all(resource)` y cualquier recurso relacionado configurado en `invalidateKeys`.
- `useResourceExtras` cachea `fetchEstructura` y `fetchDependencias` con `queryKeys.custom(resource, "estructura" | "dependencias", id)`, mientras que `activar` y `desactivar` delegan en `mutateItemWith` (invalidación automática).

### 2.5 Otros puntos integrados
- `src/hooks/useUsuario.js`: `fetchPerfil` usa `useQuery` + `queryClient.fetchQuery` con `queryKeys.perfil()`.
- `src/pages/Perfil.jsx`: al actualizar el perfil, invalida `queryKeys.perfil()` y `queryKeys.all("usuario")` además de `revalidator.revalidate()`.
- `src/pages/inventario/BienDetallePage.jsx`: la carga de `insumosCompatibles` usa `useQuery` con `queryKeys.custom("bien", "insumos-compatibles", String(id))`.

---

## 3. Guía de uso e implementación

### 3.1 Crear un nuevo recurso CRUD
1. Creá el servicio con `createCrudService("/mi-recurso")`.
2. Creá el hook de dominio componiendo `useCrud`:

```js
import { miRecursoService } from "@/services/miRecursoService";
import { useCrud } from "@/hooks/useCrud";

export function useMiRecurso(options = {}) {
  return useCrud(miRecursoService, options);
}
```

3. Consumilo en la página:

```js
const recurso = useMiRecurso({
  autoFetch: true,
  initialParams: { page: 1, limit: 20 },
});
```

### 3.2 Agregar una query personalizada
Cuando necesites leer un endpoint específico fuera del listado CRUD estándar, usá `useQuery` junto con `queryKeys.custom`:

```js
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import { bienService } from "@/services/inventario/bienService";

const resumenQuery = useQuery({
  queryKey: queryKeys.custom("bien", "resumen", { anio: 2026 }),
  queryFn: ({ signal }) => bienService.getResumen({ anio: 2026 }, { signal }),
  enabled: Boolean(habilitado),
});
```

### 3.3 Mutaciones e invalidación cross-resource
Por defecto, cualquier mutación de `useCrud` invalida `queryKeys.all(resource)`. Si una mutación afecta también a otros recursos (por ejemplo, asignar un bien afecta a `bien` y `movimiento-bien`), podés declarar `invalidateKeys`:

- **A nivel de hook**:
```js
const asignaciones = useAsignacion({
  invalidateKeys: ["bien", "movimiento-bien"],
});
```

- **A nivel de operación puntual**:
```js
await asignaciones.create(payload, {
  invalidateKeys: ["bien", queryKeys.detail("bien", bienId)],
});
```

- **Invalidación manual desde un componente**:
```js
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";

const queryClient = useQueryClient();
await queryClient.invalidateQueries({ queryKey: queryKeys.all("bien") });
```

### 3.4 Buenas prácticas
- **Usá siempre `queryKeys`**: nunca escribas arrays de keys ad-hoc fuera de `src/lib/queryClient.js`.
- **Pasá `{ signal }`** a los métodos de servicio dentro de `queryFn` para cancelar requests obsoletos al desmontar o cambiar filtros.
- **No dupliques server state en `useState`**: derivá los valores directamente desde `query.data` (o `crud.data`) y reservá `useState` para estado puramente de UI (modales, tabs, formularios).
- **Desactivá caché solo cuando sea indispensable**: pasá `{ cache: false }` a `useCrud` únicamente en pantallas que requieran datos en tiempo real en cada lectura.
