// Hook de empleado: gestiona nómina activa, estructura jerárquica y vínculos laborales o patrimoniales.
import { useCallback } from "react";
import { empleadoService } from "@/services/organizacion/empleadoService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useEmpleado(options = {}) {
  const crud = useCrud(empleadoService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(empleadoService, crud);
  const { appendCreatedWith, execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          empleadoService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearSubordinado = useCallback(
    (id, data, reqOptions = {}) =>
      appendCreatedWith(
        (signal) =>
          empleadoService.crearSubordinado(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [appendCreatedWith],
  );

  const crearAdscripcion = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          empleadoService.crearAdscripcion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearResponsabilidad = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          empleadoService.crearResponsabilidad(id, data, {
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
          empleadoService.crearAsignacion(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    crearSubordinado,
    crearAdscripcion,
    crearResponsabilidad,
    crearAsignacion,
  };
}
