// Hook de movimiento de insumo: acceso de solo lectura al historial inmutable de movimientos de stock.
import { useCallback } from "react";
import { movimientoInsumoService } from "@/services/insumos/movimientoInsumoService";
import { useCrud } from "@/hooks/useCrud";

export function useMovimientoInsumo(options = {}) {
  const crud = useCrud(movimientoInsumoService, options);
  const { execute, fetchListWith } = crud;

  const fetchDetalle = useCallback(
    (id, reqOptions = {}) =>
      execute(
        (signal) =>
          movimientoInsumoService.getDetalle(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const fetchPorInsumo = useCallback(
    (insumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          movimientoInsumoService.getPorInsumo(insumoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorTipo = useCallback(
    (tipo, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          movimientoInsumoService.getPorTipo(tipo, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorRemito = useCallback(
    (remitoInsumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          movimientoInsumoService.getPorRemito(remitoInsumoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    fetchDetalle,
    fetchPorInsumo,
    fetchPorTipo,
    fetchPorRemito,
  };
}
