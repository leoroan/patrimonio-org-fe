// Servicio de depósito: administra espacios de resguardo patrimonial y consulta de dependencias.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/deposito";

export const depositoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivos: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activos${serializeParams(params)}`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
