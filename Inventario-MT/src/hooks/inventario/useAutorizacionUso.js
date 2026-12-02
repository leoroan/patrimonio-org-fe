// Hook de autorización de uso: coordina autorizaciones activas, su estructura y vigencia operativa.
import { useCallback } from "react";
import { autorizacionUsoService } from "@/services/inventario/autorizacionUsoService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useAutorizacionUso(options = {}) {
  const crud = useCrud(autorizacionUsoService, {
    fetchMethod: "getActivas",
    ...options,
  });
  const extras = useResourceExtras(autorizacionUsoService, crud);
  const { fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          autorizacionUsoService.getActivas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  return {
    ...crud,
    ...extras,
    fetchActivas,
  };
}
