// Hook de remito de insumo: consulta, confirmación y anulación de remitos de consumibles.
import { useCallback } from "react";
import { remitoInsumoService } from "@/services/insumos/remitoInsumoService";
import { useCrud } from "@/hooks/useCrud";

export function useRemitoInsumo(options = {}) {
  const crud = useCrud(remitoInsumoService, options);
  const { execute, fetchListWith, mutateItemWith } = crud;

  const fetchPorEstado = useCallback(
    (estado, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoInsumoService.getPorEstado(estado, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorOrdenCompra = useCallback(
    (ordenCompraId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          remitoInsumoService.getPorOrdenCompra(ordenCompraId, {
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
          remitoInsumoService.getDetalle(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const confirmar = useCallback(
    (id, reqOptions = {}) => {
      const extraKeys = Array.isArray(reqOptions.invalidateKeys)
        ? reqOptions.invalidateKeys
        : reqOptions.invalidateKeys
          ? [reqOptions.invalidateKeys]
          : [];
      return mutateItemWith(
        id,
        (signal) =>
          remitoInsumoService.confirmar(id, { ...reqOptions, signal }),
        {
          ...reqOptions,
          invalidateKeys: ["stockinsumo", "movimientoinsumo", ...extraKeys],
        },
      );
    },
    [mutateItemWith],
  );

  const anular = useCallback(
    (id, payload, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          remitoInsumoService.anular(id, payload, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchPorEstado,
    fetchPorOrdenCompra,
    fetchDetalle,
    confirmar,
    anular,
  };
}
