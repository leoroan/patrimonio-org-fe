// Servicio de sesión: encapsula endpoints de autenticación y registro sobre /session.
import { api } from "@/lib/apiClient";

const RESOURCE_PATH = "/session";

export const sessionService = Object.freeze({
  login: (credentials, options = {}) =>
    api.post(`${RESOURCE_PATH}/login`, credentials, options),
  logout: (options = {}) =>
    api.post(`${RESOURCE_PATH}/logout`, undefined, options),
  register: (data, options = {}) =>
    api.post(`${RESOURCE_PATH}/register`, data, options),
});
