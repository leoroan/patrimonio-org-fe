// Coordina login, consulta de sesión y logout sin exponer ni persistir el token del backend.
import { api, ApiError } from "@/lib/apiClient";
import { usuarioService } from "@/services/usuarioService";

const PERMISSIONS_STORAGE_KEY = "inventario-mt.permissions";

// Guarda únicamente permisos para ayudar a la UI; la autorización real siempre pertenece al backend.
function storePermissions(permissions) {
  if (permissions === undefined) return;
  try {
    window.sessionStorage.setItem(
      PERMISSIONS_STORAGE_KEY,
      JSON.stringify(permissions),
    );
  } catch {
    // La sesión con cookie sigue funcionando aunque el navegador bloquee el almacenamiento local.
  }
}

// Lee permisos de esta pestaña, evitando que una falla de almacenamiento rompa el login.
function readStoredPermissions() {
  try {
    const value = window.sessionStorage.getItem(PERMISSIONS_STORAGE_KEY);
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

// Elimina el único dato de sesión que conserva JavaScript: los permisos destinados a la interfaz.
function clearStoredPermissions() {
  try {
    window.sessionStorage.removeItem(PERMISSIONS_STORAGE_KEY);
  } catch {
    // No hay más estado local que limpiar si sessionStorage está deshabilitado.
  }
}

// Normaliza perfiles con una envoltura user/usuario o con los campos del usuario en la raíz.
function getUserFromProfile(profile) {
  return profile?.user ?? profile?.usuario ?? profile?.profile ?? profile;
}

// El perfil puede ser la fuente preferida de permisos; si no los incluye, se usa el respaldo de sesión.
function getPermissionsFromProfile(profile, user) {
  return profile?.permissions ?? user?.permissions ?? readStoredPermissions();
}

export const authService = Object.freeze({
  /**
   * Inicia sesión y conserva solo los permisos necesarios para mostrar la interfaz.
   * @param {{username: string, password: string}} credentials
   * @returns {Promise<{permissions: unknown}>}
   */
  async login({ username, password }) {
    clearStoredPermissions();
    const response = await api.post("/session/login", { username, password });

    // El token del body se descarta de forma intencional: la cookie httpOnly la administra el navegador.
    const permissions = response?.permissions ?? response?.payload?.permissions;
    storePermissions(permissions);
    return { permissions };
  },

  /**
   * Reconstruye la sesión consultando el endpoint protegido y devuelve null ante un 401.
   * @returns {Promise<{user: unknown, permissions: unknown}|null>}
   */
  async getSession() {
    try {
      const profile = await usuarioService.getPerfil();
      if (!profile) return null;

      const user = getUserFromProfile(profile);
      const permissions = getPermissionsFromProfile(profile, user);
      storePermissions(permissions);
      return { user, permissions };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },

  /**
   * Solicita al backend invalidar la cookie y limpia siempre el respaldo de permisos.
   * El navegador no puede borrar una cookie httpOnly: el servidor debe responder con clearCookie.
   */
  async logout() {
    try {
      await api.post("/session/logout");
    } catch (error) {
      // Un 404 solo indica que el backend aún no expone logout; la cookie requiere soporte del servidor.
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
    } finally {
      clearStoredPermissions();
    }
  },
});
