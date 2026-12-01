// Hook de adscripción de empleado: consulta adscripciones vigentes o por legajo y permite su cierre.
import { useCallback } from "react";
import { adscripcionEmpleadoService } from "@/services/organizacion/adscripcionEmpleadoService";
import { useCrud } from "@/hooks/useCrud";

export function useAdscripcionEmpleado(options = {}) {
  const crud = useCrud(adscripcionEmpleadoService, options);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchVigentes = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          adscripcionEmpleadoService.getVigentes(params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorEmpleado = useCallback(
    (empleadoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          adscripcionEmpleadoService.getPorEmpleado(empleadoId, {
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
          adscripcionEmpleadoService.finalizar(id, data, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchVigentes,
    fetchPorEmpleado,
    finalizar,
  };
}
