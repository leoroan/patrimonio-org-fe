// Servicio de detalle de remito de insumo: administra las líneas de insumos asociadas a un remito.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/remitoinsumodetalle";

export const remitoInsumoDetalleService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getPorRemito: (remitoInsumoId, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/remito-insumo/${encodeURIComponent(remitoInsumoId)}`,
      options,
    ),
  getPorInsumo: (insumoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/insumo/${encodeURIComponent(insumoId)}`, options),
  getDetalle: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/detalle`, options),
});
