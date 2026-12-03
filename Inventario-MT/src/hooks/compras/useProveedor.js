// Hook de proveedores: coordina el padrón de proveedores activos y consultas por CUIT.
import { useCallback } from "react";
import { proveedorService } from "@/services/compras/proveedorService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useProveedor(options = {}) {
  const crud = useCrud(proveedorService, {
    fetchMethod: "getActivos",
    ...options,
  });
  const extras = useResourceExtras(proveedorService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          proveedorService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorCuit = useCallback(
    (cuit, reqOptions = {}) =>
      execute(
        (signal) => proveedorService.getPorCuit(cuit, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    fetchPorCuit,
  };
}
