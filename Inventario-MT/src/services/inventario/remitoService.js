// Servicio de remito: gestiona comprobantes patrimoniales y sus transiciones de confirmación o anulación.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/remito";

export const remitoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getPendientes: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/pendientes${serializeParams(params)}`, options),
  confirmar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/confirmar`, data, options),
  anular: (id, data, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/anular`, data, options),
});
