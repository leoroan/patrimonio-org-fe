// Declara el flujo de rutas y centraliza las comprobaciones de autenticación por subdominio.
import { createBrowserRouter, matchRoutes, redirect } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { authService } from "@/services/authService";
import RootLayout from "@/layouts/RootLayout";
import ProtectedLayout from "@/layouts/ProtectedLayout";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import RootHydrateFallback from "@/components/RootHydrateFallback";

// El action de logout limpia el caché local y permite al backend invalidar la cookie si implementa el endpoint.
async function logoutAction() {
  await authService.logout();
  return redirect("/login");
}

// El loader raíz hidrata la sesión; una API caída no debe impedir el acceso a páginas públicas.
async function rootLoader() {
  try {
    return await authService.getSession();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
      return {
        user: null,
        permissions: [],
        sessionUnavailable: true,
      };
    }
    throw error;
  }
}

// Protege todas las rutas privadas: exige sesión y verifica el permiso declarado en handle.permiso.
async function protectedLoader({ request }) {
  const session = await authService.getSession();
  const url = new URL(request.url);
  if (!session) {
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/login?redirectTo=${encodeURIComponent(returnTo)}`);
  }

  const matches = matchRoutes(router.routes, url.pathname) ?? [];
  const requiredPermiso = matches
    .map((m) => m.route?.handle?.permiso)
    .find(Boolean);

  if (requiredPermiso && !session.permissions.includes(requiredPermiso)) {
    throw redirect("/403");
  }

  return session;
}

const router = createBrowserRouter([
  {
    path: "/",
    id: "root",
    Component: RootLayout,
    ErrorBoundary: RouteErrorBoundary,
    HydrateFallback: RootHydrateFallback,
    loader: rootLoader,
    children: [
      { index: true, lazy: () => import("@/pages/Home") },
      { path: "about", lazy: () => import("@/pages/About") },
      { path: "login", lazy: () => import("@/pages/Login") },
      { path: "logout", action: logoutAction },
      { path: "403", lazy: () => import("@/pages/Forbidden") },
      {
        id: "protected",
        Component: ProtectedLayout,
        loader: protectedLoader,
        children: [
          { path: "perfil", lazy: () => import("@/pages/Perfil") },
          { path: "panel", lazy: () => import("@/pages/PanelDominio") },

          // Subdominio 1: Organización
          {
            path: "organizacion/empresas",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/organizacion/EmpresasPage"),
          },
          {
            path: "organizacion/empresas/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/organizacion/EmpresaDetallePage"),
          },
          {
            path: "organizacion/direcciones",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/organizacion/DireccionesPage"),
          },
          {
            path: "organizacion/empleados",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/organizacion/EmpleadosPage"),
          },
          {
            path: "organizacion/empleados/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/organizacion/EmpleadoDetallePage"),
          },

          // Subdominio 2: Infraestructura
          {
            path: "infraestructura/edificios",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/infraestructura/EdificiosPage"),
          },
          {
            path: "infraestructura/edificios/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/infraestructura/EdificioDetallePage"),
          },
          {
            path: "infraestructura/ubicaciones",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/infraestructura/UbicacionesPage"),
          },

          // Subdominio 3: Inventario y extensiones
          {
            path: "inventario/categorias",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/inventario/CategoriasBienPage"),
          },
          {
            path: "inventario/bienes",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/inventario/BienesPage"),
          },
          {
            path: "inventario/bienes/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/inventario/BienDetallePage"),
          },
          {
            path: "inventario/operaciones",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/inventario/OperacionesInventarioPage"),
          },

          // Catálogo base
          {
            path: "catalogo/marcas",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/catalogo/MarcasPage"),
          },
          {
            path: "catalogo/modelos",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/catalogo/ModelosPage"),
          },

          // Compras
          {
            path: "compras/proveedores",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/compras/ProveedoresPage"),
          },
          {
            path: "compras/ordenes-compra",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/compras/OrdenesCompraPage"),
          },

          // Insumos
          {
            path: "insumos/catalogo",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/insumos/InsumosPage"),
          },
          {
            path: "insumos/stock",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/insumos/StockInsumosPage"),
          },
          {
            path: "insumos/remitos",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/insumos/RemitosInsumosPage"),
          },
          {
            path: "insumos/remitos/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/insumos/RemitoInsumoDetallePage"),
          },
          {
            path: "insumos/movimientos",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/insumos/MovimientosInsumosPage"),
          },

          // Subdominio 4: Trazabilidad documental e histórica
          {
            path: "trazabilidad/remitos",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/trazabilidad/RemitosPage"),
          },
          {
            path: "trazabilidad/remitos/:id",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/trazabilidad/RemitoDetallePage"),
          },
          {
            path: "trazabilidad/movimientos",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/trazabilidad/MovimientosBienPage"),
          },

          // Subdominio 5: Acceso y auditoría
          {
            path: "acceso/usuarios",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/acceso/UsuariosPage"),
          },
          {
            path: "acceso/roles",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/acceso/RolesPermisosPage"),
          },
          {
            path: "acceso/auditoria",
            handle: { permiso: "leer" },
            lazy: () => import("@/pages/acceso/AuditoriaPage"),
          },
        ],
      },
      { path: "*", lazy: () => import("@/pages/NotFound") },
    ],
  },
]);

// Exporta el router para que main.jsx pueda montarlo con RouterProvider.
export default router;
