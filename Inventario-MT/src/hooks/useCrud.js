// Hook CRUD reutilizable: coordina estados de pantalla, peticiones y cancelación al desmontar.
import { useCallback, useEffect, useRef, useState } from "react";

// Devuelve un identificador común para sincronizar colecciones con APIs que usen id o _id.
function getItemId(item) {
  return item?.id ?? item?._id;
}

// Normaliza colecciones comunes sin imponer un modelo de datos específico a los recursos.
function asList(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.items)) return result.items;
  return [];
}

/**
 * Expone operaciones CRUD y estados reactivos para cualquier servicio compatible.
 * Receta para un recurso nuevo en tres pasos: crear servicio, componer este hook y usarlo desde una página.
 * @param {object} service Servicio creado con createCrudService o compatible.
 * @param {{autoFetch?: boolean}} options
 */
export function useCrud(service, { autoFetch = false } = {}) {
  const [data, setData] = useState([]);
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const requestsRef = useRef(new Set());
  const mountedRef = useRef(false);

  // Al desmontar, aborta cada petición para evitar trabajo y actualizaciones tardías.
  useEffect(() => {
    const pendingRequests = requestsRef.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pendingRequests.forEach((controller) => controller.abort());
      pendingRequests.clear();
    };
  }, []);

  // Ejecuta una operación con señal propia y sincroniza los estados compartidos del hook.
  const runRequest = useCallback(async (operation, options = {}) => {
    const controller = new AbortController();
    const externalSignal = options.signal;
    const abortFromExternal = () => controller.abort();
    if (externalSignal?.aborted) controller.abort();
    else externalSignal?.addEventListener("abort", abortFromExternal, { once: true });

    requestsRef.current.add(controller);
    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      return await operation(controller.signal);
    } catch (requestError) {
      if (requestError?.name !== "AbortError" && mountedRef.current) {
        setError(requestError);
      }
      throw requestError;
    } finally {
      externalSignal?.removeEventListener("abort", abortFromExternal);
      requestsRef.current.delete(controller);
      if (mountedRef.current) setLoading(requestsRef.current.size > 0);
    }
  }, []);

  // Actualiza la lista desde el servidor y devuelve la respuesta original al consumidor.
  const fetchAll = useCallback(
    (params = {}, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.getAll(params, { ...options, signal });
        if (mountedRef.current) setData(asList(result));
        return result;
      }, options),
    [runRequest, service],
  );

  // Carga un registro y lo deja disponible como item seleccionado.
  const fetchOne = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.getById(id, { ...options, signal });
        if (mountedRef.current) setItem(result);
        return result;
      }, options),
    [runRequest, service],
  );

  // Crea un registro y agrega el resultado devuelto a la colección local.
  const create = useCallback(
    (payload, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.create(payload, { ...options, signal });
        if (mountedRef.current && result != null) {
          setData((current) => [...current, result]);
        }
        return result;
      }, options),
    [runRequest, service],
  );

  // Actualiza la colección y el elemento seleccionado cuando coinciden sus identificadores.
  const update = useCallback(
    (id, payload, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.update(id, payload, { ...options, signal });
        if (mountedRef.current && result != null) {
          setData((current) =>
            current.map((entry) =>
              String(getItemId(entry)) === String(id) ? result : entry,
            ),
          );
          setItem((current) =>
            current && String(getItemId(current)) === String(id) ? result : current,
          );
        }
        return result;
      }, options),
    [runRequest, service],
  );

  // Elimina el elemento local después de que el servidor confirme la operación.
  const remove = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.remove(id, { ...options, signal });
        if (mountedRef.current) {
          setData((current) =>
            current.filter((entry) => String(getItemId(entry)) !== String(id)),
          );
          setItem((current) =>
            current && String(getItemId(current)) === String(id) ? null : current,
          );
        }
        return result;
      }, options),
    [runRequest, service],
  );

  // La carga automática es optativa porque algunos recursos solo necesitan consultas bajo demanda.
  useEffect(() => {
    if (autoFetch) fetchAll().catch(() => {});
  }, [autoFetch, fetchAll]);

  return { data, item, loading, error, fetchAll, fetchOne, create, update, remove };
}
