// Hook de vínculo rol-permiso: expone consulta, alta y revocación (sin operación update).
import { rolPermisoService } from "@/services/acceso/rolPermisoService";
import { useCrud } from "@/hooks/useCrud";

export function useRolPermiso(options = {}) {
  return useCrud(rolPermisoService, options);
}
