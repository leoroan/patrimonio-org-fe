// Servicio de modelos: administra modelos por marca y categoría, con compatibilidad de insumos.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/modelo";

export const modeloService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivos: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activos${serializeParams(params)}`, options),
  getPorMarca: (marcaId, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/marca/${encodeURIComponent(marcaId)}${serializeParams(params)}`,
      options,
    ),
  getPorCategoria: (categoriaBienId, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/categoria/${encodeURIComponent(categoriaBienId)}${serializeParams(params)}`,
      options,
    ),
  getInsumosCompatibles: (id, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/insumos-compatibles`,
      options,
    ),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
