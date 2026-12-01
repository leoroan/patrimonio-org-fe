// Servicio de empleado: gestiona personal, línea jerárquica, adscripciones, responsabilidades y asignaciones.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/empleado";

export const empleadoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivos: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activos${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearSubordinado: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/subordinados`, data, options),
  crearAdscripcion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/adscripciones`, data, options),
  crearResponsabilidad: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/responsabilidades`, data, options),
  crearAsignacion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/asignaciones`, data, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
