// Hook de asignación: consulta asignaciones vigentes, por bien o empleado, y permite finalizarlas.
import { useCallback } from "react";
import { asignacionService } from "@/services/inventario/asignacionService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useAsignacion(options = {}) {
  const crud = useCrud(asignacionService, options);
  const extras = useResourceExtras(asignacionService, crud);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchVigentes = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          asignacionService.getVigentes(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorBien = useCallback(
    (bienId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          asignacionService.getPorBien(bienId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorEmpleado = useCallback(
    (empleadoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          asignacionService.getPorEmpleado(empleadoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const finalizar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          asignacionService.finalizar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    ...extras,
    fetchVigentes,
    fetchPorBien,
    fetchPorEmpleado,
    finalizar,
  };
}
