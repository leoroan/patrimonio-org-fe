// Servicio de componente de bien: vincula bienes compuestos con sus partes instaladas e historial.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/componentebien";

export const componenteBienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getVigentes: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/vigentes${serializeParams(params)}`, options),
  getPorBienPadre: (bienPadreId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien-padre/${encodeURIComponent(bienPadreId)}`, options),
  getPorBienComponente: (bienComponenteId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien-componente/${encodeURIComponent(bienComponenteId)}`, options),
  desinstalar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desinstalar`, data, options),
});
