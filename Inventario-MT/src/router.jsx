// Declara el flujo de rutas y centraliza las comprobaciones de autenticación por subdominio.
import { createBrowserRouter, matchRoutes, redirect } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { queryClient } from "@/lib/queryClient";
import { authService } from "@/services/authService";
import {
  ACCIONES,
  PERMISOS,
  RECURSOS,
  hasPermission,
  permiso,
} from "@/domain/permissions";
import RootLayout from "@/layouts/RootLayout";
import ProtectedLayout from "@/layouts/ProtectedLayout";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import RootHydrateFallback from "@/components/RootHydrateFallback";

// El action de logout limpia la caché de TanStack Query y permite al backend invalidar la cookie.
async function logoutAction() {
  try {
    await authService.logout();
  } finally {
    queryClient.clear();
  }
  return redirect("/login");
}

// El loader raíz hidrata la sesión; una API caída o un 403 en perfil no debe trabar la aplicación.
async function rootLoader() {
  try {
    return await authService.getSession();
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 0 || error.status === 403 || error.status >= 500)
    ) {
      return {
        user: null,
        permissions: [],
        sessionUnavailable: error.status !== 403,
        sessionForbidden: error.status === 403,
      };
    }
    throw error;
  }
}

// Protege todas las rutas privadas: exige sesión y verifica el permiso declarado en handle.permiso.
async function protectedLoader({ request }) {
  let session;
  try {
    session = await authService.getSession();
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      throw redirect("/403");
    }
    throw error;
  }
  const url = new URL(request.url);
  if (!session) {
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/login?redirectTo=${encodeURIComponent(returnTo)}`);
  }

  const matches = matchRoutes(router.routes, url.pathname) ?? [];
  const requiredPermiso = matches
    .map((m) => m.route?.handle?.permiso)
    .find(Boolean);

  if (requiredPermiso && !hasPermission(session.permissions, requiredPermiso)) {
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
      {
        path: "verificacion-view",
        lazy: () => import("@/pages/auth/VerificacionEmailPage"),
      },
      {
        path: "restaurar-password",
        lazy: () => import("@/pages/auth/RestaurarPasswordPage"),
      },
      {
        path: "establecer-contrasenia",
        lazy: () => import("@/pages/auth/EstablecerContraseniaPage"),
      },
      { path: "logout", action: logoutAction },
      { path: "403", lazy: () => import("@/pages/Forbidden") },
      {
        id: "protected",
        Component: ProtectedLayout,
        loader: protectedLoader,
        children: [
          { path: "perfil", lazy: () => import("@/pages/Perfil") },
          { path: "panel", lazy: () => import("@/pages/PanelDominio") },

          // Modo Fácil: vistas guiadas por tareas y exploración en cascada
          {
            path: "facil",
            lazy: () => import("@/pages/explorer/EasyHomePage"),
          },
          {
            path: "facil/explorar",
            handle: {
              permiso: [
                PERMISOS.EDIFICIO.VER,
                PERMISOS.UBICACION.VER,
                PERMISOS.OFICINA.VER,
                PERMISOS.DEPOSITO.VER,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyExplorerPage"),
          },
          {
            path: "facil/movimientos",
            handle: {
              permiso: [
                PERMISOS.ASIGNACION.VER,
                PERMISOS.REMITO.VER,
                PERMISOS.BIEN.VER,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyMovimientosPage"),
          },
          {
            path: "facil/altas-bajas",
            handle: {
              permiso: [
                PERMISOS.BIEN.VER,
                PERMISOS.BIEN.CREAR,
                PERMISOS.BIEN.EDITAR,
                PERMISOS.BIEN.DAR_DE_BAJA,
                PERMISOS.BIEN.CAMBIAR_ESTADO,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyAltasBajasPage"),
          },
          {
            path: "facil/mantenimiento",
            handle: {
              permiso: PERMISOS.REPARACION_BIEN.VER,
            },
            lazy: () => import("@/pages/explorer/EasyMantenimientoPage"),
          },
          {
            path: "facil/historial",
            handle: {
              permiso: [
                PERMISOS.MOVIMIENTO_BIEN.VER,
                PERMISOS.MOVIMIENTO_INSUMO.VER,
                PERMISOS.ASIGNACION.VER,
                PERMISOS.AUDITORIA.VER,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyHistorialPage"),
          },
          {
            path: "facil/insumos",
            handle: {
              permiso: [
                PERMISOS.INSUMO.VER,
                PERMISOS.STOCK_INSUMO.VER,
                PERMISOS.REMITO_INSUMO.VER,
                PERMISOS.MOVIMIENTO_INSUMO.VER,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyInsumosPage"),
          },
          {
            path: "facil/reportes",
            handle: {
              permiso: [
                PERMISOS.BIEN.VER,
                PERMISOS.STOCK_INSUMO.VER,
                PERMISOS.INSUMO.VER,
              ],
            },
            lazy: () => import("@/pages/explorer/EasyReportesPage"),
          },

          // Subdominio 1: Organización
          {
            path: "organizacion/empresas",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EMPRESA) },
            lazy: () => import("@/pages/organizacion/EmpresasPage"),
          },
          {
            path: "organizacion/empresas/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EMPRESA) },
            lazy: () => import("@/pages/organizacion/EmpresaDetallePage"),
          },
          {
            path: "organizacion/direcciones",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.DIRECCION) },
            lazy: () => import("@/pages/organizacion/DireccionesPage"),
          },
          {
            path: "organizacion/empleados",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EMPLEADO) },
            lazy: () => import("@/pages/organizacion/EmpleadosPage"),
          },
          {
            path: "organizacion/empleados/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EMPLEADO) },
            lazy: () => import("@/pages/organizacion/EmpleadoDetallePage"),
          },

          // Subdominio 2: Infraestructura
          {
            path: "infraestructura/edificios",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EDIFICIO) },
            lazy: () => import("@/pages/infraestructura/EdificiosPage"),
          },
          {
            path: "infraestructura/edificios/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.EDIFICIO) },
            lazy: () => import("@/pages/infraestructura/EdificioDetallePage"),
          },
          {
            path: "infraestructura/ubicaciones",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.UBICACION) },
            lazy: () => import("@/pages/infraestructura/UbicacionesPage"),
          },

          // Subdominio 3: Inventario y extensiones
          {
            path: "inventario/categorias",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN) },
            lazy: () => import("@/pages/inventario/CategoriasBienPage"),
          },
          {
            path: "inventario/bienes",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.BIEN) },
            lazy: () => import("@/pages/inventario/BienesPage"),
          },
          {
            path: "inventario/bienes/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.BIEN) },
            lazy: () => import("@/pages/inventario/BienDetallePage"),
          },
          {
            path: "inventario/operaciones",
            handle: {
              permiso: [
                permiso(ACCIONES.VER, RECURSOS.ASIGNACION),
                permiso(ACCIONES.VER, RECURSOS.AUTORIZACION_USO),
                permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN),
                permiso(ACCIONES.VER, RECURSOS.COMPONENTE_BIEN),
              ],
            },
            lazy: () => import("@/pages/inventario/OperacionesInventarioPage"),
          },

          // Catálogo base
          {
            path: "catalogo/marcas",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.MARCA) },
            lazy: () => import("@/pages/catalogo/MarcasPage"),
          },
          {
            path: "catalogo/modelos",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.MODELO) },
            lazy: () => import("@/pages/catalogo/ModelosPage"),
          },

          // Compras
          {
            path: "compras/proveedores",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.PROVEEDOR) },
            lazy: () => import("@/pages/compras/ProveedoresPage"),
          },
          {
            path: "compras/ordenes-compra",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA) },
            lazy: () => import("@/pages/compras/OrdenesCompraPage"),
          },
          {
            path: "compras/ordenes-compra/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA) },
            lazy: () => import("@/pages/compras/OrdenCompraDetallePage"),
          },

          // Insumos
          {
            path: "insumos/catalogo",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.INSUMO) },
            lazy: () => import("@/pages/insumos/InsumosPage"),
          },
          {
            path: "insumos/stock",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO) },
            lazy: () => import("@/pages/insumos/StockInsumosPage"),
          },
          {
            path: "insumos/remitos",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.REMITO_INSUMO) },
            lazy: () => import("@/pages/insumos/RemitosInsumosPage"),
          },
          {
            path: "insumos/remitos/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.REMITO_INSUMO) },
            lazy: () => import("@/pages/insumos/RemitoInsumoDetallePage"),
          },
          {
            path: "insumos/movimientos",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_INSUMO) },
            lazy: () => import("@/pages/insumos/MovimientosInsumosPage"),
          },

          // Subdominio 4: Trazabilidad documental e histórica
          {
            path: "trazabilidad/remitos",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.REMITO) },
            lazy: () => import("@/pages/trazabilidad/RemitosPage"),
          },
          {
            path: "trazabilidad/remitos/:id",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.REMITO) },
            lazy: () => import("@/pages/trazabilidad/RemitoDetallePage"),
          },
          {
            path: "trazabilidad/movimientos",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN) },
            lazy: () => import("@/pages/trazabilidad/MovimientosBienPage"),
          },

          // Subdominio 5: Acceso y auditoría
          {
            path: "acceso/usuarios",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.USUARIO) },
            lazy: () => import("@/pages/acceso/UsuariosPage"),
          },
          {
            path: "acceso/roles",
            handle: {
              permiso: [
                permiso(ACCIONES.VER, RECURSOS.ROL),
                permiso(ACCIONES.VER, RECURSOS.PERMISO),
                permiso(ACCIONES.VER, RECURSOS.ROL_PERMISO),
              ],
            },
            lazy: () => import("@/pages/acceso/RolesPermisosPage"),
          },
          {
            path: "acceso/auditoria",
            handle: { permiso: permiso(ACCIONES.VER, RECURSOS.AUDITORIA) },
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
