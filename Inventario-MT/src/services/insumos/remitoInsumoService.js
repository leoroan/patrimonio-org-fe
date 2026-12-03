// Servicio de remito de insumo: gestión de comprobantes de ingreso, entrega, traslado, devolución y baja.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/remitoinsumo";

export const remitoInsumoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getPorEstado: (estado, options = {}) =>
    api.get(`${RESOURCE_PATH}/estado/${encodeURIComponent(estado)}`, options),
  getPorOrdenCompra: (ordenCompraId, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/orden-compra/${encodeURIComponent(ordenCompraId)}`,
      options,
    ),
  getDetalle: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/detalle`, options),
  confirmar: (id, options = {}) =>
    api.put(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/confirmar`,
      undefined,
      options,
    ),
  anular: (id, payload, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/anular`, payload, options),
});
