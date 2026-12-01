// Hook de usuario: suma la consulta de perfil a las operaciones CRUD genéricas.
import { useCallback, useEffect, useRef, useState } from "react";
import { usuarioService } from "@/services/usuarioService";
import { useCrud } from "@/hooks/useCrud";

// Compone el CRUD de usuario y permite consultar el perfil sin enviar un identificador.
export function useUsuario() {
  const crud = useCrud(usuarioService);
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
  const fetchPerfil = useCallback(async (options = {}) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const externalSignal = options.signal;
    const abortFromExternal = () => controller.abort();
    if (externalSignal?.aborted) controller.abort();
    else
      externalSignal?.addEventListener("abort", abortFromExternal, {
        once: true,
      });

    setPerfilLoading(true);
    setPerfilError(null);
    try {
      const result = await usuarioService.getPerfil({
        ...options,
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

  return { ...crud, perfil, perfilLoading, perfilError, fetchPerfil };
}
