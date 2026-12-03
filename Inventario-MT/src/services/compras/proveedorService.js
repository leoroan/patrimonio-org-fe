// Servicio de proveedores: administra el padrón de proveedores con búsqueda por CUIT y borrado lógico.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/proveedor";

export const proveedorService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivos: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activos${serializeParams(params)}`, options),
  getPorCuit: (cuit, options = {}) =>
    api.get(`${RESOURCE_PATH}/cuit/${encodeURIComponent(cuit)}`, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
