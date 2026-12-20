// Hook de autenticación: lee una única sesión del loader raíz y permite consultar permisos y roles en la UI.
import { useRouteLoaderData } from "react-router";
import {
  ROLES,
  hasAllPermissions,
  hasPermission,
  isHiddenRole,
  normalizeRoleNames,
} from "@/domain/permissions";

// El backend sigue siendo la autoridad de autorización; este helper solo decide qué mostrar.
export function useAuth() {
  const session = useRouteLoaderData("root");
  const user = session?.user ?? null;
  const permissions = Array.isArray(session?.permissions) ? session.permissions : [];
  const roles = normalizeRoleNames(user);
  const visibleRoles = roles.filter((role) => !isHiddenRole(role));
  const isAdmin = roles.includes(ROLES.ADMIN);

  function can(permission) {
    return hasPermission(permissions, permission);
  }

  function canAll(requiredPermissions) {
    return hasAllPermissions(permissions, requiredPermissions);
  }

  function hasRole(roleOrList) {
    if (!roleOrList) return false;
    if (typeof roleOrList === "string") {
      return roles.includes(roleOrList.trim().toUpperCase());
    }
    if (Array.isArray(roleOrList)) {
      return roleOrList.some(
        (role) => typeof role === "string" && roles.includes(role.trim().toUpperCase()),
      );
    }
    return false;
  }

  return {
    user,
    permissions,
    roles,
    visibleRoles,
    isAdmin,
    isAuthenticated: Boolean(user),
    can,
    canAll,
    hasRole,
  };
}
