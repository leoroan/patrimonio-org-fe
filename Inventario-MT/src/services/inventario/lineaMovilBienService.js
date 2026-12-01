// Servicio de línea móvil de bien: administra chips y líneas telefónicas asociadas a equipos móviles.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/lineamovilbien";

export const lineaMovilBienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  activar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`, undefined, options),
  desactivar: (id, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`, undefined, options),
});
