// Servicio de autorización de uso: administra permisos operativos otorgados sobre asignaciones activas.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/autorizacionuso";

export const autorizacionUsoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
