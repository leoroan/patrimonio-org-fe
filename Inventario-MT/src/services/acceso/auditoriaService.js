// Servicio de auditoría: bitácora inmutable de eventos del sistema (solo lectura y alta).
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/auditoria";

export const auditoriaService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canUpdate: false,
    canDelete: false,
    paranoid: false,
  }),
});
