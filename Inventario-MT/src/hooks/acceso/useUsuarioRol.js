// Hook de vínculo usuario-rol: expone consulta, alta y revocación (sin operación update).
import { usuarioRolService } from "@/services/acceso/usuarioRolService";
import { useCrud } from "@/hooks/useCrud";

export function useUsuarioRol(options = {}) {
  return useCrud(usuarioRolService, options);
}
