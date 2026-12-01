// Hook de componente de bien: consulta vínculos vigentes, por bien padre o componente, y permite desinstalar.
import { useCallback } from "react";
import { componenteBienService } from "@/services/inventario/componenteBienService";
import { useCrud } from "@/hooks/useCrud";

export function useComponenteBien(options = {}) {
  const crud = useCrud(componenteBienService, options);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchVigentes = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          componenteBienService.getVigentes(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorBienPadre = useCallback(
    (bienPadreId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          componenteBienService.getPorBienPadre(bienPadreId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorBienComponente = useCallback(
    (bienComponenteId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          componenteBienService.getPorBienComponente(bienComponenteId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const desinstalar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          componenteBienService.desinstalar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchVigentes,
    fetchPorBienPadre,
    fetchPorBienComponente,
    desinstalar,
  };
}
