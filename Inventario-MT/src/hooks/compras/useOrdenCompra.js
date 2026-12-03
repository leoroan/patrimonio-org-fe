// Hook de órdenes de compra: coordina filtros por empresa/proveedor/estado y transiciones cerrar/anular.
import { useCallback } from "react";
import { ordenCompraService } from "@/services/compras/ordenCompraService";
import { useCrud } from "@/hooks/useCrud";

export function useOrdenCompra(options = {}) {
  const crud = useCrud(ordenCompraService, {
    fetchMethod: "getAll",
    ...options,
  });
  const { fetchListWith, mutateItemWith } = crud;

  const fetchPorEmpresa = useCallback(
    (empresaId, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          ordenCompraService.getPorEmpresa(empresaId, params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorProveedor = useCallback(
    (proveedorId, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          ordenCompraService.getPorProveedor(proveedorId, params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const fetchPorEstado = useCallback(
    (estado, params = {}, reqOptions = {}) =>
      fetchListWith(
        (signal) =>
          ordenCompraService.getPorEstado(estado, params, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [fetchListWith],
  );

  const cerrar = useCallback(
    (id, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => ordenCompraService.cerrar(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const anular = useCallback(
    (id, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => ordenCompraService.anular(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  return {
    ...crud,
    fetchPorEmpresa,
    fetchPorProveedor,
    fetchPorEstado,
    cerrar,
    anular,
  };
}
