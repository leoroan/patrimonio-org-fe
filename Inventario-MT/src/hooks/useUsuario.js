// Hook de usuario: suma perfil de sesión, gestión de estado de cuenta y flujo de credenciales al CRUD.
import { useCallback, useEffect, useRef, useState } from "react";
import { usuarioService } from "@/services/usuarioService";
import { useCrud } from "@/hooks/useCrud";

// Compone el CRUD de usuario y permite consultar el perfil sin enviar un identificador.
export function useUsuario(options = {}) {
  const crud = useCrud(usuarioService, options);
  const { execute, mutateItemWith } = crud;
  const [perfil, setPerfil] = useState(null);
  const [perfilLoading, setPerfilLoading] = useState(false);
  const [perfilError, setPerfilError] = useState(null);
  const requestRef = useRef(null);

  // Cancela la petición específica de perfil al desmontar el componente consumidor.
  useEffect(
    () => () => {
      requestRef.current?.abort();
    },
    [],
  );

  // Reemplaza una carga previa del perfil y conserva el error para mostrarlo en la interfaz.
  const fetchPerfil = useCallback(async (reqOptions = {}) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const externalSignal = reqOptions.signal;
    const abortFromExternal = () => controller.abort();
    if (externalSignal?.aborted) controller.abort();
    else {
      externalSignal?.addEventListener("abort", abortFromExternal, {
        once: true,
      });
    }

    setPerfilLoading(true);
    setPerfilError(null);
    try {
      const result = await usuarioService.getPerfil({
        ...reqOptions,
        signal: controller.signal,
      });
      setPerfil(result);
      return result;
    } catch (error) {
      if (error?.name !== "AbortError") setPerfilError(error);
      throw error;
    } finally {
      externalSignal?.removeEventListener("abort", abortFromExternal);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPerfilLoading(false);
      }
    }
  }, []);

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
    perfil,
    perfilLoading,
    perfilError,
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
