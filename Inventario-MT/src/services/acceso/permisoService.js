// Servicio de permiso: consulta y administra acciones autorizables del sistema.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/permiso";

export const permisoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  getPorAccion: (accion, options = {}) =>
    api.get(`${RESOURCE_PATH}/accion/${encodeURIComponent(accion)}`, options),
});
