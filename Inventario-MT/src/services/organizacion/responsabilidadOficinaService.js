// Servicio de responsabilidad de oficina: gestiona designaciones vigentes e históricas de responsables.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/responsabilidadoficina";

export const responsabilidadOficinaService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getVigentes: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/vigentes${serializeParams(params)}`, options),
  getPorOficina: (oficinaId, options = {}) =>
    api.get(`${RESOURCE_PATH}/oficina/${encodeURIComponent(oficinaId)}`, options),
  getPorEmpleado: (empleadoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/empleado/${encodeURIComponent(empleadoId)}`, options),
  finalizar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/finalizar`, data, options),
});
