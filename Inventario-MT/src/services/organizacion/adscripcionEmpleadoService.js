// Servicio de adscripción de empleado: registra períodos de pertenencia funcional a direcciones u oficinas.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/adscripcionempleado";

export const adscripcionEmpleadoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getVigentes: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/vigentes${serializeParams(params)}`, options),
  getPorEmpleado: (empleadoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/empleado/${encodeURIComponent(empleadoId)}`, options),
  finalizar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/finalizar`, data, options),
});
