// Hook de empresa: coordina CRUD, activación, consulta de estructura y alta de recursos hijos.
import { useCallback } from "react";
import { empresaService } from "@/services/organizacion/empresaService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useEmpresa(options = {}) {
  const crud = useCrud(empresaService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(empresaService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => empresaService.getActivas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearDireccion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          empresaService.crearDireccion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearEdificio = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          empresaService.crearEdificio(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearCategoriaBien = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          empresaService.crearCategoriaBien(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivas,
    crearDireccion,
    crearEdificio,
    crearCategoriaBien,
  };
}
