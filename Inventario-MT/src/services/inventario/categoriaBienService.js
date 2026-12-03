// Servicio de categoría de bien: administra el clasificador jerárquico de bienes patrimoniales.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/categoriabien";

export const categoriaBienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  getPorNaturaleza: (naturaleza, params = {}, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/naturaleza/${encodeURIComponent(naturaleza)}${serializeParams(params)}`,
      options,
    ),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearSubcategoria: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/subcategorias`, data, options),
  crearBien: (id, data, options = {}) =>
    api.post(`${RESOURCE_PATH}/${encodeURIComponent(id)}/bienes`, data, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
