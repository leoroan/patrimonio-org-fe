// Hook de modelos: coordina modelos activos, filtros por marca/categoría e insumos compatibles.
import { useCallback } from "react";
import { modeloService } from "@/services/catalogo/modeloService";
import { useCrud, useResourceExtras } from "@/hooks/useCrud";

export function useModelo(options = {}) {
  const crud = useCrud(modeloService, {
    ...options,
    initialParams: { activo: true, ...options.initialParams },
  });
  const extras = useResourceExtras(modeloService, crud);
  const { execute, fetchListWith } = crud;

  const fetchActivos = useCallback(
    (params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) => modeloService.getActivos(params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorMarca = useCallback(
    (marcaId, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          modeloService.getPorMarca(marcaId, params, { ...reqOptions, signal }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorCategoria = useCallback(
    (categoriaBienId, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          modeloService.getPorCategoria(categoriaBienId, params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchInsumosCompatibles = useCallback(
    (id, reqOptions = {}) =>
      execute(
        (signal) =>
          modeloService.getInsumosCompatibles(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    ...extras,
    fetchActivos,
    fetchPorMarca,
    fetchPorCategoria,
    fetchInsumosCompatibles,
  };
}
