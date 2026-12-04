// Hook de categoría de bien: coordina clasificador activo, jerarquía y alta de subcategorías o bienes.
import { useCallback } from "react";
import { categoriaBienService } from "@/services/inventario/categoriaBienService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useCategoriaBien(options = {}) {
  const crud = useCrud(categoriaBienService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(categoriaBienService, crud);
  const { appendCreatedWith, execute, fetchListWith } = crud;

  const fetchActivas = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          categoriaBienService.getActivas(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorNaturaleza = useCallback(
    (naturaleza, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          categoriaBienService.getPorNaturaleza(naturaleza, params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const crearSubcategoria = useCallback(
    (id, data, reqOptions = {}) =>
      appendCreatedWith(
        (signal) =>
          categoriaBienService.crearSubcategoria(id, data, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [appendCreatedWith],
  );

  const crearBien = useCallback(
    (id, data, reqOptions = {}) =>
      execute(
        (signal) =>
          categoriaBienService.crearBien(id, data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivas,
    fetchPorNaturaleza,
    crearSubcategoria,
    crearBien,
  };
}
