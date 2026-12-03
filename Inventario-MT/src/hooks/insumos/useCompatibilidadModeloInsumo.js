// Hook de compatibilidad modelo-insumo: consulta y administra vínculos entre modelos técnicos e insumos.
import { useCallback } from "react";
import { compatibilidadModeloInsumoService } from "@/services/insumos/compatibilidadModeloInsumoService";
import { useCrud } from "@/hooks/useCrud";

export function useCompatibilidadModeloInsumo(options = {}) {
  const crud = useCrud(compatibilidadModeloInsumoService, options);
  const { execute, fetchListWith } = crud;

  const fetchPorModelo = useCallback(
    (modeloId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          compatibilidadModeloInsumoService.getPorModelo(modeloId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorInsumo = useCallback(
    (insumoId, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          compatibilidadModeloInsumoService.getPorInsumo(insumoId, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchDetalle = useCallback(
    (id, reqOptions = {}) =>
      execute(
        (signal) =>
          compatibilidadModeloInsumoService.getDetalle(id, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    fetchPorModelo,
    fetchPorInsumo,
    fetchDetalle,
  };
}
