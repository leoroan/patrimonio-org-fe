// Hook de sesión: ejecuta inicio, cierre de sesión y registro con control de carga y cancelación.
import { useCallback } from "react";
import { sessionService } from "@/services/acceso/sessionService";
import { useCrud } from "@/hooks/useCrud";

export function useSession(options = {}) {
  const crud = useCrud(sessionService, options);
  const { execute } = crud;

  const login = useCallback(
    (credentials, reqOptions = {}) =>
      execute(
        (signal) =>
          sessionService.login(credentials, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const logout = useCallback(
    (reqOptions = {}) =>
      execute(
        (signal) => sessionService.logout({ ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  const register = useCallback(
    (data, reqOptions = {}) =>
      execute(
        (signal) => sessionService.register(data, { ...reqOptions, signal }),
        reqOptions,
      ),
    [execute],
  );

  return {
    ...crud,
    login,
    logout,
    register,
  };
}
