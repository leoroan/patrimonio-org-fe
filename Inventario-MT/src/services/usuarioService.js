// Servicio de usuario: hereda CRUD con borrado lógico y expone operaciones de cuenta y credenciales.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/usuario";

function buildTokenEndpoint(path, token) {
  const cleanToken = typeof token === "string" ? token.trim() : token;
  if (!cleanToken) return path;
  return `${path}?token=${encodeURIComponent(cleanToken)}`;
}

// La ruta del perfil identifica al usuario desde la cookie, por eso no recibe un id del navegador.
export const usuarioService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getPerfil: (options = {}) =>
    api.get(`${RESOURCE_PATH}/perfil?scope=withPermisosScope`, options),
  deshabilitar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/deshabilitar/${encodeURIComponent(id)}`, undefined, options),
  rehabilitar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/rehabilitar/${encodeURIComponent(id)}`, undefined, options),
  verificarEmail: (data, options = {}) => {
    const { token, ...rest } = data ?? {};
    const body = Object.keys(rest).length > 0 ? rest : undefined;
    return api.post(
      buildTokenEndpoint(`${RESOURCE_PATH}/verificar-email`, token),
      body,
      options,
    );
  },
  reenviarVerificacion: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/reenviar-verificacion`, data, options),
  recuperarContrasenia: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/recuperar-contrasenia`, data, options),
  establecerContraseniaInicial: (data, options = {}) => {
    const { token, password, ...rest } = data ?? {};
    return api.post(
      buildTokenEndpoint(
        `${RESOURCE_PATH}/establecer-contrasenia-inicial`,
        token,
      ),
      { password, ...rest },
      options,
    );
  },
  reenviarEnlaceContraseniaInicial: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/reenviar-enlace-contrasenia-inicial`, data, options),
  cambiarContrasenia: (data, options = {}) => {
    const { token, password, ...rest } = data ?? {};
    return api.post(
      buildTokenEndpoint(`${RESOURCE_PATH}/cambiar-contrasenia`, token),
      { password, ...rest },
      options,
    );
  },
});
