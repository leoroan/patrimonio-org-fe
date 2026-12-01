// Hook de bien patrimonial: gestiona inventario disponible, estructura, cambios de estado y bajas.
import { useCallback } from "react";
import { bienService } from "@/services/inventario/bienService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useBien(options = {}) {
  const crud = useCrud(bienService, options);
  const extras = useResourceExtras(bienService, crud);
  const { fetchListWith, mutateItemWith } = crud;

  const fetchDisponibles = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => bienService.getDisponibles(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const cambiarEstado = useCallback(
    (id, data, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => bienService.cambiarEstado(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const darDeBaja = useCallback(
    (id, data = {}, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => bienService.darDeBaja(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    ...extras,
    fetchDisponibles,
    cambiarEstado,
    darDeBaja,
  };
}
