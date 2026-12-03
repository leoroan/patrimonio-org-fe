// Servicio de compatibilidad entre modelos técnicos e insumos (ej. impresoras y tóners).
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/compatibilidadmodeloinsumo";

export const compatibilidadModeloInsumoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getPorModelo: (modeloId, options = {}) =>
    api.get(`${RESOURCE_PATH}/modelo/${encodeURIComponent(modeloId)}`, options),
  getPorInsumo: (insumoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/insumo/${encodeURIComponent(insumoId)}`, options),
  getDetalle: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/detalle`, options),
});
