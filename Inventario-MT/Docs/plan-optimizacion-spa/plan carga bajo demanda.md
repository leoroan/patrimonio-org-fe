# Plan de Optimización: Carga Bajo Demanda en Todo el Sitio

Objetivo: eliminar las ráfagas de requests en frío (`19` hooks en una sola vista), reducir el riesgo de `429` (rate limit) y mejorar los tiempos de carga **sin perder la experiencia SPA ni reescribir el backend**.

---

## Principios de Arquitectura a Aplicar

1. **Aislamiento por pestaña (`Tab` = subcomponente)**:
   - Nunca declarar hooks de todas las pestañas en la página padre.
   - Renderizar condicionalmente `{activeTab === "reparaciones" && <TabReparaciones bienId={id} />}` para que el hook solo se monte y dispare cuando el usuario entra a esa pestaña.
2. **Catálogos diferidos (`enabled: showForm`)**:
   - Los `SearchableSelect` de alta/edición (Marcas, Modelos, Proveedores, Empleados, Oficinas, Órdenes de compra) **no deben hacer `autoFetch: true` al entrar a la página**.
   - Se habilitan recién cuando el usuario abre el formulario (`autoFetch: showForm`) o al montar el componente del formulario.
3. **Listados sin cruce innecesario**:
   - Donde el backend ya devuelve objetos anidados (`row.marca?.nombre`, `row.empleado?.apellido`), usar esos datos en la tabla en lugar de descargar catálogos enteros con `noPagination: true` solo para armar un `Map`.
4. **Caché diferenciado por tipo de dato**:
   - Mantener `staleTime: 2 min` para datos operativos (bienes, remitos, movimientos).
   - Subir `staleTime` (ej. `10–15 min`) para catálogos casi estáticos (`Marcas`, `Categorías`, `Empresas`, `Edificios`, `Roles`, `Permisos`).

---

## Hoja de Ruta por Fases (ordenada por impacto)

### Fase 0 — Base reutilizable (1 cambio transversal)

- Verificar en [useCrud.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/useCrud.js) que `autoFetch` sea reactivo (si pasa de `false` a `true` al abrir un formulario, dispare la query automáticamente sin necesitar código extra en cada página).
- Permitir pasar `staleTime` opcional por hook para catálogos lentos/estáticos.

### Fase 1 — Vistas de detalle pesadas (mayor impacto: -60% a -80% de requests)

1. **[BienDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/BienDetallePage.jsx)** _(de 19 hooks → ~1–2 al entrar)_:
   - Extraer cada pestaña a su propio componente en `src/pages/inventario/components/bien-detalle/`:
     - `BienResumenTab.jsx` (solo datos del bien; catálogos de edición solo si `editing === true`)
     - `BienAsignacionesTab.jsx` (`useAsignacion`, `useEmpleado`, `useOficina`, `useDireccion`)
     - `BienAutorizacionesTab.jsx` (`useAutorizacionUso`, `useEmpleado`)
     - `BienComponentesTab.jsx` (`useComponenteBien`, `useBien`)
     - `BienReparacionesTab.jsx` (`useReparacionBien`, `useProveedor`)
     - `BienLineaMovilTab.jsx` (`useLineaMovilBien`)
     - `BienMovimientosTab.jsx` (`useMovimientoBien`, `useUbicacion`, `useEmpleado`)
2. **[EmpleadoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/organizacion/EmpleadoDetallePage.jsx)** _(de 9 hooks → 1 al entrar)_:
   - Separar en pestañas/secciones bajo demanda: `Adscripciones`, `Responsabilidades`, `Asignaciones`, `Autorizaciones`, `Usuario vinculado`.
3. **[EdificioDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/infraestructura/EdificioDetallePage.jsx)** _(de 7 hooks → 1–2 al entrar)_:
   - Cargar `Ubicaciones`, `Oficinas`, `Depósitos` y `Responsabilidades` solo en la pestaña activa.
4. **[RemitoInsumoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/insumos/RemitoInsumoDetallePage.jsx)** y **[RemitoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/RemitoDetallePage.jsx)** _(7 y 5 hooks)_:
   - Cargar el remito + sus ítems al entrar; diferir catálogos de `Insumos`, `Ubicaciones`, `Empleados`, `Oficinas` al momento de agregar/editar ítems.

### Fase 2 — Vistas multipestaña y listados con formularios ocultos

1. **[OperacionesInventarioPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/OperacionesInventarioPage.jsx)** _(8 hooks)_:
   - Aislar cada pestaña operativa (`Asignaciones`, `Autorizaciones`, `Reparaciones`, `Componentes`) en su componente hijo para que solo cargue la pestaña visible.
2. **[DireccionesPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/organizacion/DireccionesPage.jsx)** _(7 hooks, 10 `noPagination`)_:
   - Diferir `Edificios`, `Ubicaciones`, `Empleados`, `Bienes` al panel de detalle/dependencias o al formulario de alta/edición.
3. **[BienesPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/BienesPage.jsx)**, **[InsumosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/insumos/InsumosPage.jsx)**, **[MovimientosInsumosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/insumos/MovimientosInsumosPage.jsx)**, **[StockInsumosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/insumos/StockInsumosPage.jsx)** y **[MovimientosBienPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/MovimientosBienPage.jsx)**:
   - Diferir los catálogos de `SearchableSelect` a `showForm === true` (o al abrir filtros avanzados) siempre que la tabla ya reciba los nombres desde el backend.

### Fase 3 — Acceso y catálogos medianos (pulido final)

1. **[UsuariosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/acceso/UsuariosPage.jsx)**:
   - Cargar `roles` y `usuarioRoles` solo al abrir el panel de roles de un usuario (o mantener conteo desde el backend si ya viene en el usuario).
   - Cargar `empleados` (`noPagination: true`) solo al abrir el formulario de alta/edición (`showForm === true`).
2. **[OrdenesCompraPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/compras/OrdenesCompraPage.jsx)**, **[ModelosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/catalogo/ModelosPage.jsx)**, **[RemitosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/RemitosPage.jsx)** y **[RemitosInsumosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/insumos/RemitosInsumosPage.jsx)**:
   - Aplicar `autoFetch: showForm` en catálogos de formulario donde la tabla no los necesite para renderizar.

---

## Criterio de Verificación por Fase

Para cada vista migrada, validar en DevTools → Network:

1. **Carga inicial en frío**: cantidad de requests disparados al entrar (objetivo: `<= 3` en vistas de detalle/listado).
2. **Al abrir una pestaña o formulario**: se disparan solo los requests de esa sección.
3. **Al volver a la misma pestaña (< 2 min)**: `0` requests nuevos (servido por TanStack Query).
4. **Build de producción**: `npm run build` sin errores ni warnings nuevos.
