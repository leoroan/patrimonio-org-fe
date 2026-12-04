// Hook de usuario: suma perfil de sesión (TanStack Query), gestión de estado de cuenta y flujo de credenciales al CRUD.
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import { usuarioService } from "@/services/usuarioService";
import { useCrud } from "@/hooks/useCrud";

// Compone el CRUD de usuario y permite consultar el perfil sin enviar un identificador.
export function useUsuario(options = {}) {
  const queryClient = useQueryClient();
  const crud = useCrud(usuarioService, options);
  const { execute, mutateItemWith } = crud;

  const perfilQuery = useQuery({
    queryKey: queryKeys.perfil(),
    queryFn: ({ signal }) => usuarioService.getPerfil({ signal }),
    enabled: Boolean(options.autoFetchPerfil),
  });

  // Consulta o refresca el perfil en la caché de TanStack Query.
  const fetchPerfil = useCallback(
    (reqOptions = {}) => {
      const { force = false, ...rest } = reqOptions;
      return queryClient.fetchQuery({
        queryKey: queryKeys.perfil(),
        queryFn: ({ signal }) => usuarioService.getPerfil({ ...rest, signal }),
        staleTime: force ? 0 : undefined,
      });
    },
    [queryClient],
  );

  const deshabilitar = useCallback(
    (id, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => usuarioService.deshabilitar(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const rehabilitar = useCallback(
    (id, reqOptions = {}) =>
      mutateItemWith(
        id,
        (signal) => usuarioService.rehabilitar(id, { ...reqOptions, signal }),
        reqOptions,
      ),
    [mutateItemWith],
  );

  const verificarEmail = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) => usuarioService.verificarEmail(data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const reenviarVerificacion = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) =>
          usuarioService.reenviarVerificacion(data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const recuperarContrasenia = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) =>
          usuarioService.recuperarContrasenia(data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const establecerContraseniaInicial = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) =>
          usuarioService.establecerContraseniaInicial(data, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [execute],
  );

  const reenviarEnlaceContraseniaInicial = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) =>
          usuarioService.reenviarEnlaceContraseniaInicial(data, {
            ...reqOptions,
            signal,
          }),
        reqOptions,
      ),
    [execute],
  );

  const cambiarContrasenia = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) =>
          usuarioService.cambiarContrasenia(data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    perfil: perfilQuery.data ?? null,
    perfilLoading: perfilQuery.isFetching,
    perfilError: perfilQuery.error ?? null,
    fetchPerfil,
    deshabilitar,
    rehabilitar,
    verificarEmail,
    reenviarVerificacion,
    recuperarContrasenia,
    establecerContraseniaInicial,
    reenviarEnlaceContraseniaInicial,
    cambiarContrasenia,
  };
}
