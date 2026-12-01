// Hook de auditoría: consulta y alta sobre bitácora inmutable (sin operaciones update ni remove).
import { auditoriaService } from "@/services/acceso/auditoriaService";
import { useCrud } from "@/hooks/useCrud";

export function useAuditoria(options = {}) {
  return useCrud(auditoriaService, options);
}
