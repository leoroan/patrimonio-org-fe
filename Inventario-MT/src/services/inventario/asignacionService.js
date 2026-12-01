// Servicio de asignación: registra entregas vigentes e históricas de bienes a destinatarios exclusivos.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/asignacion";

export const asignacionService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  getVigentes: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/vigentes${serializeParams(params)}`, options),
  getPorBien: (bienId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien/${encodeURIComponent(bienId)}`, options),
  getPorEmpleado: (empleadoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/empleado/${encodeURIComponent(empleadoId)}`, options),
  finalizar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/finalizar`, data, options),
});
