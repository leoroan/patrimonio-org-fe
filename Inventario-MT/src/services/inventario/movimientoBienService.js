// Servicio de movimiento de bien: registro histórico inmutable de eventos patrimoniales (sin edición ni borrado).
import { api } from "@/lib/apiClient";
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/movimientobien";

export const movimientoBienService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canUpdate: false,
    canDelete: false,
    paranoid: false,
  }),
  getPorBien: (bienId, options = {}) =>
    api.get(`${RESOURCE_PATH}/bien/${encodeURIComponent(bienId)}`, options),
  getPorRemito: (remitoId, options = {}) =>
    api.get(`${RESOURCE_PATH}/remito/${encodeURIComponent(remitoId)}`, options),
});
