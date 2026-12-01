// Hook de movimiento de bien: acceso inmutable (lectura y alta, sin update ni remove) al historial patrimonial.
import { useCallback } from "react";
import { movimientoBienService } from "@/services/inventario/movimientoBienService";
import { useCrud } from "@/hooks/useCrud";

export function useMovimientoBien(options = {}) {
  const crud = useCrud(movimientoBienService, options);
  const { fetchListWith } = crud;

  const fetchPorBien = useCallback(
    (bienId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          movimientoBienService.getPorBien(bienId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorRemito = useCallback(
    (remitoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          movimientoBienService.getPorRemito(remitoId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    fetchPorBien,
    fetchPorRemito,
  };
}
