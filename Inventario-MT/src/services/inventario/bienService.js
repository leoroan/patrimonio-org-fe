// Servicio de bien patrimonial: gestiona el ciclo de vida, disponibilidad y estado operativo de activos.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/bien";

export const bienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getDisponibles: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/disponibles${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  getInsumosCompatibles: (id, options = {}) =>
    api.get(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/insumos-compatibles`,
      options,
    ),
  cambiarEstado: (id, data, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estado`, data, options),
  darDeBaja: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/baja`, data, options),
});
