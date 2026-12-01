// Servicio de vínculo rol-permiso: alta, consulta y revocación sin actualización intermedia.
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/rolpermiso";

export const rolPermisoService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canUpdate: false,
    paranoid: false,
  }),
});
