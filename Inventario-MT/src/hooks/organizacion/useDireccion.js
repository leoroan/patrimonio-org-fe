// Hook de dirección: coordina jerarquía organizativa, dependencias y creación de entidades vinculadas.
import { useCallback } from "react";
import { direccionService } from "@/services/organizacion/direccionService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useDireccion(options = {}) {
  const crud = useCrud(direccionService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(direccionService, crud);
  const { appendCreatedWith, execute, fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          direccionService.getActivas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearSubdireccion = useCallback(
    (id, data, reqOptions = {}) =>
      appendCreatedWith(
        (signal) =>
          direccionService.crearSubdireccion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [appendCreatedWith],
  );

  const crearOficina = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          direccionService.crearOficina(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearAdscripcion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          direccionService.crearAdscripcion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearAsignacion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          direccionService.crearAsignacion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivas,
    crearSubdireccion,
    crearOficina,
    crearAdscripcion,
    crearAsignacion,
  };
}
