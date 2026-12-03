// Servicio de órdenes de compra: administra compras institucionales y sus transiciones de estado.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/ordencompra";

export const ordenCompraService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getPorEmpresa: (empresaId, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/empresa/${encodeURIComponent(empresaId)}${serializeParams(params)}`,
      options,
    ),
  getPorProveedor: (proveedorId, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/proveedor/${encodeURIComponent(proveedorId)}${serializeParams(params)}`,
      options,
    ),
  getPorEstado: (estado, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/estado/${encodeURIComponent(estado)}${serializeParams(params)}`,
      options,
    ),
  cerrar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/cerrar`, undefined, options),
  anular: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/anular`, undefined, options),
});
