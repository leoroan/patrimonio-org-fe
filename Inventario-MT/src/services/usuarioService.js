// Servicio de usuario: hereda CRUD con borrado lógico y expone operaciones de cuenta y credenciales.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/usuario";

// La ruta del perfil identifica al usuario desde la cookie, por eso no recibe un id del navegador.
export const usuarioService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getPerfil: (options = {}) =>
    api.get(`${RESOURCE_PATH}/perfil?scope=withPermisosScope`, options),
  deshabilitar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/deshabilitar/${encodeURIComponent(id)}`, undefined, options),
  rehabilitar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/rehabilitar/${encodeURIComponent(id)}`, undefined, options),
  verificarEmail: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/verificar-email`, data, options),
  reenviarVerificacion: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/reenviar-verificacion`, data, options),
  recuperarContrasenia: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/recuperar-contrasenia`, data, options),
  establecerContraseniaInicial: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/establecer-contrasenia-inicial`, data, options),
  reenviarEnlaceContraseniaInicial: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/reenviar-enlace-contrasenia-inicial`, data, options),
  cambiarContrasenia: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/cambiar-contrasenia`, data, options),
});
