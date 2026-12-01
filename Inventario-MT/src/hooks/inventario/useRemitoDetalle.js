// Hook de detalle de remito: consulta renglones por remito o bien y expone sus dependencias.
import { useCallback } from "react";
import { remitoDetalleService } from "@/services/inventario/remitoDetalleService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useRemitoDetalle(options = {}) {
  const crud = useCrud(remitoDetalleService, options);
  const extras = useResourceExtras(remitoDetalleService, crud);
  const { fetchListWith } = crud;

  const fetchPorRemito = useCallback(
    (remitoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoDetalleService.getPorRemito(remitoId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorBien = useCallback(
    (bienId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoDetalleService.getPorBien(bienId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    ...extras,
    fetchPorRemito,
    fetchPorBien,
  };
}
