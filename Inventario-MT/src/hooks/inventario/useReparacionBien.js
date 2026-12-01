// Hook de reparación de bien: gestiona órdenes abiertas, filtros por estado o bien y ciclo técnico.
import { useCallback } from "react";
import { reparacionBienService } from "@/services/inventario/reparacionBienService";
import { useCrud } from "@/hooks/useCrud";

export function useReparacionBien(options = {}) {
  const crud = useCrud(reparacionBienService, options);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchAbiertas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          reparacionBienService.getAbiertas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorEstado = useCallback(
    (estado, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          reparacionBienService.getPorEstado(estado, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorBien = useCallback(
    (bienId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          reparacionBienService.getPorBien(bienId, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const iniciar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          reparacionBienService.iniciar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const finalizar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          reparacionBienService.finalizar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const cancelar = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) =>
          reparacionBienService.cancelar(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchAbiertas,
    fetchPorEstado,
    fetchPorBien,
    iniciar,
    finalizar,
    cancelar,
  };
}
