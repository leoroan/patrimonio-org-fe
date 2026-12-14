// Coordina login, consulta de sesión y logout sin exponer ni persistir el token del backend.
import { api, ApiError } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { usuarioService } from "@/services/usuarioService";

// Normaliza perfiles con envoltura payload/user/usuario/profile o con los campos del usuario en la raíz.
function getUserFromProfile(profile) {
  const data = profile?.payload ?? profile;
  return data?.user ?? data?.usuario ?? data?.profile ?? data;
}

// Normaliza los permisos del perfil a una lista plana de códigos (string[]).
function getPermissionsFromProfile(profile, user) {
  const rawPermisos = profile?.permisos ?? user?.permisos;
  if (Array.isArray(rawPermisos)) {
    return rawPermisos
      .map((p) => (typeof p === "string" ? p : p?.accion))
      .filter(Boolean);
  }

  const rawPermissions = profile?.permissions ?? user?.permissions;
  if (Array.isArray(rawPermissions)) {
    return rawPermissions.filter((p) => typeof p === "string");
  }

  return [];
}

export const authService = Object.freeze({
  /**
   * Inicia sesión; la cookie httpOnly queda administrada por el navegador.
   * @param {{username: string, password: string}} credentials
   * @returns {Promise<{permissions: string[]}>}
   */
  async login({ username, password }) {
    const response = await api.post("/session/login", { username, password });
    queryClient.removeQueries({ queryKey: queryKeys.perfil() });

    // El token del body se descarta de forma intencional: la cookie httpOnly la administra el navegador.
    const permissions = response?.permissions ?? response?.payload?.permissions ?? [];
    return { permissions: Array.isArray(permissions) ? permissions : [] };
  },

  /**
   * Reconstruye la sesión consultando el perfil con permisos vía TanStack Query
   * (deduplica llamadas simultáneas de rootLoader + protectedLoader y cachea entre rutas).
   * Devuelve null ante un 401.
   * @returns {Promise<{user: unknown, permissions: string[]}|null>}
   */
  async getSession() {
    return queryClient.fetchQuery({
      queryKey: queryKeys.perfil(),
      staleTime: 1000 * 60 * 15,
      gcTime: 1000 * 60 * 30,
      queryFn: async () => {
        try {
          const profile = await usuarioService.getPerfil();
          if (!profile) return null;

          const user = getUserFromProfile(profile);
          const permissions = getPermissionsFromProfile(profile, user);
          return { user, permissions };
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) return null;
          throw error;
        }
      },
    });
  },

  /**
   * Solicita al backend invalidar la cookie de sesión.
   * El navegador no puede borrar una cookie httpOnly: el servidor debe responder con clearCookie.
   */
  async logout() {
    try {
      await api.post("/session/logout");
    } catch (error) {
      // Un 404 solo indica que el backend aún no expone logout; la cookie requiere soporte del servidor.
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
    } finally {
      queryClient.removeQueries({ queryKey: queryKeys.perfil() });
    }
  },
});
