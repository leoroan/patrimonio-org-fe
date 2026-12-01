// Servicio de vínculo usuario-rol: alta, consulta y revocación sin actualización intermedia.
import { createCrudService } from "@/services/createCrudService";

const RESOURCE_PATH = "/usuariorol";

export const usuarioRolService = Object.freeze({
  ...createCrudService(RESOURCE_PATH, {
    canUpdate: false,
    paranoid: false,
  }),
});
