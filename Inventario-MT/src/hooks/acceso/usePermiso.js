// Hook de permiso: administra catálogo de permisos, consulta por acción y dependencias.
import { useCallback } from "react";
import { permisoService } from "@/services/acceso/permisoService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function usePermiso(options = {}) {
  const crud = useCrud(permisoService, options);
  const extras = useResourceExtras(permisoService, crud);
  const { fetchListWith } = crud;

  const fetchPorAccion = useCallback(
    (accion, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          permisoService.getPorAccion(accion, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    ...extras,
    fetchPorAccion,
  };
}
