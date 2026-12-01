// Servicio de detalle de remito: gestiona renglones de operaciones patrimoniales por remito o bien.
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/remitodetalle";

export const remitoDetalleService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, { paranoid: false }),
  getDependencias: (id, options = {}) =>
    api.get(`${RESOURCE_PATH}/${encodeURIComponent(id)}/dependencias`, options),
  getPorRemito: (remitoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/remito/${encodeURIComponent(remitoId)}`, options),
  getPorBien: (bienId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien/${encodeURIComponent(bienId)}`, options),
});
