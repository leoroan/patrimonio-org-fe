// Hook de oficina: coordina oficinas activas, su estructura y alta de adscripciones, responsables o asignaciones.
import { useCallback } from "react";
import { oficinaService } from "@/services/infraestructura/oficinaService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useOficina(options = {}) {
  const crud = useCrud(oficinaService, options);
  const extras = useResourceExtras(oficinaService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => oficinaService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearAdscripcion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          oficinaService.crearAdscripcion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearResponsabilidad = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          oficinaService.crearResponsabilidad(id, data, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [execute],
  );

  const crearAsignacion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          oficinaService.crearAsignacion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    fetchActivas: fetchActivos,
    crearAdscripcion,
    crearResponsabilidad,
    crearAsignacion,
  };
}
