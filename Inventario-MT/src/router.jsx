// Declara el flujo de rutas y centraliza las comprobaciones de autenticación por subdominio.
import { createBrowserRouter, redirect } from "react-router";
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

// Protege todas las rutas privadas y redirige a login conservando el destino solicitado.
async function protectedLoader({ request }) {
  const session = await authService.getSession();
  if (!session) {
    const url = new URL(request.url);
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/login?redirectTo=${encodeURIComponent(returnTo)}`);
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
            lazy: () => import("@/pages/organizacion/EmpresasPage"),
          },
          {
            path: "organizacion/empresas/:id",
            lazy: () => import("@/pages/organizacion/EmpresaDetallePage"),
          },
          {
            path: "organizacion/direcciones",
            lazy: () => import("@/pages/organizacion/DireccionesPage"),
          },
          {
            path: "organizacion/empleados",
            lazy: () => import("@/pages/organizacion/EmpleadosPage"),
          },
          {
            path: "organizacion/empleados/:id",
            lazy: () => import("@/pages/organizacion/EmpleadoDetallePage"),
          },

          // Subdominio 2: Infraestructura
          {
            path: "infraestructura/edificios",
            lazy: () => import("@/pages/infraestructura/EdificiosPage"),
          },
          {
            path: "infraestructura/edificios/:id",
            lazy: () => import("@/pages/infraestructura/EdificioDetallePage"),
          },
          {
            path: "infraestructura/ubicaciones",
            lazy: () => import("@/pages/infraestructura/UbicacionesPage"),
          },

          // Subdominio 3: Inventario y extensiones
          {
            path: "inventario/categorias",
            lazy: () => import("@/pages/inventario/CategoriasBienPage"),
          },
          {
            path: "inventario/bienes",
            lazy: () => import("@/pages/inventario/BienesPage"),
          },
          {
            path: "inventario/bienes/:id",
            lazy: () => import("@/pages/inventario/BienDetallePage"),
          },
          {
            path: "inventario/operaciones",
            lazy: () => import("@/pages/inventario/OperacionesInventarioPage"),
          },

          // Subdominio 4: Trazabilidad documental e histórica
          {
            path: "trazabilidad/remitos",
            lazy: () => import("@/pages/trazabilidad/RemitosPage"),
          },
          {
            path: "trazabilidad/remitos/:id",
            lazy: () => import("@/pages/trazabilidad/RemitoDetallePage"),
          },
          {
            path: "trazabilidad/movimientos",
            lazy: () => import("@/pages/trazabilidad/MovimientosBienPage"),
          },

          // Subdominio 5: Acceso y auditoría
          {
            path: "acceso/usuarios",
            lazy: () => import("@/pages/acceso/UsuariosPage"),
          },
          {
            path: "acceso/roles",
            lazy: () => import("@/pages/acceso/RolesPermisosPage"),
          },
          {
            path: "acceso/auditoria",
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
