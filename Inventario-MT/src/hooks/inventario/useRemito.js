// Hook de remito: gestiona comprobantes pendientes y ejecuta confirmación o anulación controlada.
import { useCallback } from "react";
import { remitoService } from "@/services/inventario/remitoService";
import { useCrud } from "@/hooks/useCrud";

export function useRemito(options = {}) {
  const crud = useCrud(remitoService, options);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchPendientes = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => remitoService.getPendientes(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const confirmar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => remitoService.confirmar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const anular = useCallback(
    (id, data, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => remitoService.anular(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchPendientes,
    confirmar,
    anular,
  };
}
