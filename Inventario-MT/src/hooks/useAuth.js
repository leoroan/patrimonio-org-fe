// Hook de autenticación: lee una única sesión del loader raíz y permite consultar permisos en la UI.
import { useRouteLoaderData } from "react-router";
import { hasPermission } from "@/domain/permissions";

// El backend sigue siendo la autoridad de autorización; este helper solo decide qué mostrar.
export function useAuth() {
  const session = useRouteLoaderData("root");
  const permissions = Array.isArray(session?.permissions) ? session.permissions : [];

  function can(permission) {
    return hasPermission(permissions, permission);
  }

  return {
    user: session?.user ?? null,
    permissions: permissions ?? [],
    isAuthenticated: Boolean(session?.user),
    can,
  };
}
