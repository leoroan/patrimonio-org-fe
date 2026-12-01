// Declara el flujo de rutas y centraliza las comprobaciones de autenticación.
import { createBrowserRouter, redirect } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { authService } from "@/services/authService";
import RootLayout from "@/layouts/RootLayout";
import ProtectedLayout from "@/layouts/ProtectedLayout";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";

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

const router = createBrowserRouter([
  {
    path: "/",
    id: "root",
    Component: RootLayout,
    ErrorBoundary: RouteErrorBoundary,
    loader: rootLoader,
    children: [
      { index: true, lazy: () => import("@/pages/Home") },
      { path: "about", lazy: () => import("@/pages/About") },
      { path: "login", lazy: () => import("@/pages/Login") },
      { path: "logout", action: logoutAction },
      {
        Component: ProtectedLayout,
        children: [
          {
            path: "perfil",
            lazy: () => import("@/pages/Perfil"),
          },
        ],
      },
      { path: "*", lazy: () => import("@/pages/NotFound") },
    ],
  },
]);

// Exporta el router para que main.jsx pueda montarlo con RouterProvider.
export default router;
