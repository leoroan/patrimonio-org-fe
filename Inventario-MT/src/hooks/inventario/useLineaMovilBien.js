// Hook de línea móvil de bien: gestiona líneas activas y su activación o desactivación.
import { useCallback } from "react";
import { lineaMovilBienService } from "@/services/inventario/lineaMovilBienService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useLineaMovilBien(options = {}) {
  const crud = useCrud(lineaMovilBienService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(lineaMovilBienService, crud);
  const { fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          lineaMovilBienService.getActivas(params, { ...reqOptions, signal }),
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
