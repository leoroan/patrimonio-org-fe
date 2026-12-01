// Hook de depósito: administra depósitos activos, dependencias y estados de habilitación.
import { useCallback } from "react";
import { depositoService } from "@/services/infraestructura/depositoService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useDeposito(options = {}) {
  const crud = useCrud(depositoService, options);
  const extras = useResourceExtras(depositoService, crud);
  const { fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => depositoService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
  };
}
