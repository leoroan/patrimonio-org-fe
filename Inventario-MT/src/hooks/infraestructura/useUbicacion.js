// Hook de ubicación: gestiona ubicaciones físicas activas, dependencias y creación de oficinas, depósitos o bienes.
import { useCallback } from "react";
import { ubicacionService } from "@/services/infraestructura/ubicacionService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useUbicacion(options = {}) {
  const crud = useCrud(ubicacionService, options);
  const extras = useResourceExtras(ubicacionService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          ubicacionService.getActivas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearOficina = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          ubicacionService.crearOficina(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearDeposito = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          ubicacionService.crearDeposito(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const crearBien = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          ubicacionService.crearBien(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivas,
    crearOficina,
    crearDeposito,
    crearBien,
  };
}
