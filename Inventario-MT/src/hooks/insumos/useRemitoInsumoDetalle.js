// Hook de detalle de remito de insumo: administra las líneas de insumos asociadas a cada remito.
import { useCallback } from "react";
import { remitoInsumoDetalleService } from "@/services/insumos/remitoInsumoDetalleService";
import { useCrud } from "@/hooks/useCrud";

export function useRemitoInsumoDetalle(options = {}) {
  const crud = useCrud(remitoInsumoDetalleService, options);
  const { execute, fetchListWith } = crud;

  const fetchPorRemito = useCallback(
    (remitoInsumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoInsumoDetalleService.getPorRemito(remitoInsumoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorInsumo = useCallback(
    (insumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoInsumoDetalleService.getPorInsumo(insumoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchDetalle = useCallback(
    (id, reqOptions = {}) =>
      execute(
        (signal) =>
          remitoInsumoDetalleService.getDetalle(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    fetchPorRemito,
    fetchPorInsumo,
    fetchDetalle,
  };
}
