// Hook de rol: administra perfiles activos, dependencias y estados de habilitación o restauración.
import { useCallback } from "react";
import { rolService } from "@/services/acceso/rolService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useRol(options = {}) {
  const crud = useCrud(rolService, options);
  const extras = useResourceExtras(rolService, crud);
  const { fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => rolService.getActivos(params, { ...reqOptions, signal }),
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
