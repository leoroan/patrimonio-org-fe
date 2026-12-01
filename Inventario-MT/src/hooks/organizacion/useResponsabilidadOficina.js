// Hook de responsabilidad de oficina: gestiona responsables vigentes, historial y finalización.
import { useCallback } from "react";
import { responsabilidadOficinaService } from "@/services/organizacion/responsabilidadOficinaService";
import { useCrud } from "@/hooks/useCrud";

export function useResponsabilidadOficina(options = {}) {
  const crud = useCrud(responsabilidadOficinaService, options);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchVigentes = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          responsabilidadOficinaService.getVigentes(params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorOficina = useCallback(
    (oficinaId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          responsabilidadOficinaService.getPorOficina(oficinaId, {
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
          responsabilidadOficinaService.getPorEmpleado(empleadoId, {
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
          responsabilidadOficinaService.finalizar(id, data, {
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
    fetchPorOficina,
    fetchPorEmpleado,
    finalizar,
  };
}
