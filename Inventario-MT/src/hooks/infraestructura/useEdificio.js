// Hook de edificio: coordina inmuebles activos, estructura edilicia y alta de espacios internos.
import { useCallback } from "react";
import { edificioService } from "@/services/infraestructura/edificioService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useEdificio(options = {}) {
  const crud = useCrud(edificioService, options);
  const extras = useResourceExtras(edificioService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => edificioService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearUbicacion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          edificioService.crearUbicacion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearOficina = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          edificioService.crearOficina(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearDeposito = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          edificioService.crearDeposito(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    crearUbicacion,
    crearOficina,
    crearDeposito,
  };
}
