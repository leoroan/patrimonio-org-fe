// Servicio de dirección: administra unidades organizativas jerárquicas, oficinas y vínculos directos.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/direccion";

export const direccionService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearSubdireccion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/subdirecciones`, data, options),
  crearOficina: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/oficinas`, data, options),
  crearAdscripcion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/adscripciones-empleado`, data, options),
  crearAsignacion: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/asignaciones`, data, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
  getResumenTraspasoDirector: (id, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/traspaso-director/resumen`,
      options,
    ),
  traspasarDirector: (id, data, options = {}) =>
    api.post(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/traspaso-director`,
      data,
      options,
    ),
});
