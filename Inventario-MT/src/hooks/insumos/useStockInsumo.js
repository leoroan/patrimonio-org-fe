// Hook de stock de insumo: consulta de existencias, alertas bajo mínimo y ajustes trazados.
import { useCallback } from "react";
import { stockInsumoService } from "@/services/insumos/stockInsumoService";
import { useCrud } from "@/hooks/useCrud";

export function useStockInsumo(options = {}) {
  const crud = useCrud(stockInsumoService, options);
  const { execute, fetchListWith, invalidateCache } = crud;

  const fetchBajoMinimo = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          stockInsumoService.getBajoMinimo(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorInsumo = useCallback(
    (insumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          stockInsumoService.getPorInsumo(insumoId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorUbicacion = useCallback(
    (ubicacionId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          stockInsumoService.getPorUbicacion(ubicacionId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const ajustar = useCallback(
    (payload, reqOptions = {}) =>
      execute(async (signal) => {
        const result = await stockInsumoService.ajustar(payload, {
          ...reqOptions,
          signal,
        });
        await invalidateCache(["stockinsumo", "movimientoinsumo"]);
        return result;
      }, reqOptions),
    [execute, invalidateCache],
  );

  return {
    ...crud,
    fetchBajoMinimo,
    fetchPorInsumo,
    fetchPorUbicacion,
    ajustar,
  };
}
