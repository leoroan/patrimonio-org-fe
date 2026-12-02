// Servicio de empresa: gestiona entidades organizacionales raíz, su estructura y recursos dependientes.
import { api } from "@/lib/apiClient";
import {
  createCrudService,
  serializeParams,
} from "@/services/createCrudService";

const RESOURCE_PATH = "/empresa";

export const empresaService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: true }),
  getActivas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/activas${serializeParams(params)}`, options),
  getEstructura: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/estructura`, options),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  crearDireccion: (id, data, options = {}) =>
    api.post(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/direcciones`,
      data,
      options,
    ),
  crearEdificio: (id, data, options = {}) =>
    api.post(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/edificios`,
      data,
      options,
    ),
  crearCategoriaBien: (id, data, options = {}) =>
    api.post(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/categorias-bien`,
      data,
      options,
    ),
  activar: (id, options = {}) =>
    api.put(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/activar`,
      undefined,
      options,
    ),
  desactivar: (id, options = {}) =>
    api.put(
      `${RESOURCE_PATH}/${encodeURIComponent(id)}/desactivar`,
      undefined,
      options,
    ),
});
