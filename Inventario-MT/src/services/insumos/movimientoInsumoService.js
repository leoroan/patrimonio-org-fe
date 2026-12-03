// Servicio de movimiento de insumo: registro histórico inmutable de movimientos de stock (solo lectura).
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/movimientoinsumo";

export const movimientoInsumoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    paranoid: false,
  }),
  getDetalle: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/detalle`, options),
  getPorInsumo: (insumoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/insumo/${encodeURIComponent(insumoId)}`, options),
  getPorTipo: (tipo, options = {}) =>
    api.get(`${RESOURCE_PATH}/tipo/${encodeURIComponent(tipo)}`, options),
  getPorRemito: (remitoInsumoId, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/remito-insumo/${encodeURIComponent(remitoInsumoId)}`,
      options,
    ),
});
