// Servicio de ubicación: gestiona espacios físicos tipificados donde residen oficinas, depósitos y bienes.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/ubicacion";

export const ubicacionService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearOficina: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/oficinas`, data, options),
  crearDeposito: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/depositos`, data, options),
  crearBien: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/bienes`, data, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
