// Servicio de reparación de bien: coordina órdenes de mantenimiento y sus cambios de estado técnico.
import { api } from "@/lib/apiClient";
import { createCrudService, serializeParams } from "@/services/createCrudService";

const RESOURCE_PATH = "/reparacionbien";

export const reparacionBienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getAbiertas: (params = {}, options = {}) =>
    api.get(`${RESOURCE_PATH}/abiertas${serializeParams(params)}`, options),
  getPorEstado: (estado, options = {}) =>
    api.get(`${RESOURCE_PATH}/estado/${encodeURIComponent(estado)}`, options),
  getPorBien: (bienId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien/${encodeURIComponent(bienId)}`, options),
  iniciar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/iniciar`, data, options),
  finalizar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/finalizar`, data, options),
  cancelar: (id, data = {}, options = {}) =>
    api.put(`${RESOURCE_PATH}/${encodeURIComponent(id)}/cancelar`, data, options),
});
