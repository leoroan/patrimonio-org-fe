// Servicio de stock de insumo: consulta de existencias por ubicación y ajustes trazados (sin CRUD directo).
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/stockinsumo";

export const stockInsumoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    paranoid: false,
  }),
  getBajoMinimo: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/bajo-minimo${serializeParams(params)}`, options),
  getPorInsumo: (insumoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/insumo/${encodeURIComponent(insumoId)}`, options),
  getPorUbicacion: (ubicacionId, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/ubicacion/${encodeURIComponent(ubicacionId)}`,
      options,
    ),
  ajustar: (payload, options = {}) =>
    api.post(`${RESOURCE_PATH}/ajustar`, payload, options),
});
