// Hook de marcas: coordina el catálogo de marcas activas, estructura y dependencias.
import { useCallback } from "react";
import { marcaService } from "@/services/catalogo/marcaService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useMarca(options = {}) {
  const crud = useCrud(marcaService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(marcaService, crud);
  const { fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => marcaService.getActivas(params, { ...reqOptions, signal }),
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
