// Hook de insumo: coordina catálogo de consumibles, tóners, stock por insumo y acciones de ciclo de vida.
import { useCallback } from "react";
import { insumoService } from "@/services/insumos/insumoService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useInsumo(options = {}) {
  const crud = useCrud(insumoService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(insumoService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => insumoService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchToners = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => insumoService.getToners(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorCodigo = useCallback(
    (codigo, reqOptions = {}) =>
      execute(
        (signal) =>
          insumoService.getPorCodigo(codigo, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const fetchStock = useCallback(
    (id, reqOptions = {}) =>
      execute(
        (signal) => insumoService.getStock(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    fetchToners,
    fetchPorCodigo,
    fetchStock,
  };
}
