// Servicio de oficina: gestiona unidades operativas físicas, adscripciones, responsables y asignaciones.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/oficina";

const getActivosFn = (params = {}, options = {}) =>
  api.get(`${RESOURCE_PATH}/activos${serializeParams(params)}`, options);

export const oficinaService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivos: getActivosFn,
  getActivas: getActivosFn,
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearAdscripcion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/adscripciones`, data, options),
  crearResponsabilidad: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/responsabilidades`, data, options),
  traspasarResponsable: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/traspaso-responsable`, data, options),
  crearAsignacion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/asignaciones`, data, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
