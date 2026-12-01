// Hook de autenticación: lee una única sesión del loader raíz y permite consultar permisos en la UI.
import { useRouteLoaderData } from "react-router";

// El backend sigue siendo la autoridad de autorización; este helper solo decide qué mostrar.
export function useAuth() {
  const session = useRouteLoaderData("root");
  const permissions = session?.permissions;

  // Acepta listas y mapas comunes sin imponer una forma única al contrato de permisos.
  function can(permission) {
    if (Array.isArray(permissions)) return permissions.includes(permission);
    if (typeof permissions === "string") return permissions === permission;
    if (permissions && typeof permissions === "object") {
      for (const key of ["permissions", "roles"]) {
        const group = permissions[key];
        if (Array.isArray(group) && group.includes(permission)) return true;
        if (group && typeof group === "object" && group[permission]) return true;
      }
      return Boolean(permissions[permission]);
    }
    return false;
  }

  return {
    user: session?.user ?? null,
    permissions: permissions ?? [],
    isAuthenticated: Boolean(session?.user),
    can,
  };
}
