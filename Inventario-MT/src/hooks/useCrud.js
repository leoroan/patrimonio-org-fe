// Hook CRUD reutilizable: coordina estados de pantalla, peticiones y cancelación al desmontar.
import { useCallback, useEffect, useRef, useState } from "react";

// Devuelve un identificador común para sincronizar colecciones con APIs que usen id o _id.
function getItemId(item) {
  return item?.id ?? item?._id;
}

// Verifica si un valor representa una entidad identificable antes de reemplazar elementos en memoria.
function hasEntityId(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const id = getItemId(value);
  return id !== undefined && id !== null;
}

// Normaliza colecciones comunes sin imponer un modelo de datos específico a los recursos.
function asList(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.items)) return result.items;
  if (Array.isArray(result?.rows)) return result.rows;
  return [];
}

/**
 * Expone operaciones CRUD y estados reactivos respetando las capacidades declaradas en el servicio.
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

  const canGetAll = typeof service?.getAll === "function";
  const canGetById = typeof service?.getById === "function";
  const canCreate = typeof service?.create === "function";
  const canUpdate = typeof service?.update === "function";
  const canDelete = typeof service?.remove === "function";
  const canRestore = typeof service?.restaurar === "function";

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

  // Expone ejecución controlada con AbortSignal para endpoints personalizados de cada recurso.
  const execute = useCallback(
    (operationFn, options = {}) =>
      runRequest((signal) => operationFn(signal), options),
    [runRequest],
  );

  // Ejecuta un selector de lista personalizado y sincroniza la colección principal.
  const fetchListWith = useCallback(
    (fetcherFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await fetcherFn(signal);
        if (mountedRef.current) setData(asList(result));
        return result;
      }, options),
    [runRequest],
  );

  // Ejecuta una mutación puntual sobre un registro y sincroniza data e item cuando devuelve entidad.
  const mutateItemWith = useCallback(
    (id, mutatorFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await mutatorFn(signal);
        if (mountedRef.current && hasEntityId(result)) {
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
    [runRequest],
  );

  // Agrega un registro creado por una subruta jerárquica del mismo tipo de colección.
  const appendCreatedWith = useCallback(
    (creatorFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await creatorFn(signal);
        if (mountedRef.current && hasEntityId(result)) {
          setData((current) => [...current, result]);
        }
        return result;
      }, options),
    [runRequest],
  );

  // Actualiza la lista desde el servidor y devuelve la respuesta original al consumidor.
  const fetchAll = useCallback(
    (params = {}, options = {}) =>
      fetchListWith((signal) => service.getAll(params, { ...options, signal }), options),
    [fetchListWith, service],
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
      mutateItemWith(
        id,
        (signal) => service.update(id, payload, { ...options, signal }),
        options,
      ),
    [mutateItemWith, service],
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

  // Restaura un elemento eliminado lógicamente y actualiza o reincorpora el registro en memoria.
  const restaurar = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.restaurar(id, { ...options, signal });
        if (mountedRef.current && hasEntityId(result)) {
          setData((current) => {
            const exists = current.some(
              (entry) => String(getItemId(entry)) === String(id),
            );
            return exists
              ? current.map((entry) =>
                  String(getItemId(entry)) === String(id) ? result : entry,
                )
              : [...current, result];
          });
          setItem((current) =>
            current && String(getItemId(current)) === String(id) ? result : current,
          );
        }
        return result;
      }, options),
    [runRequest, service],
  );

  // La carga automática es optativa porque algunos recursos solo necesitan consultas bajo demanda.
  useEffect(() => {
    if (autoFetch && canGetAll) fetchAll().catch(() => {});
  }, [autoFetch, canGetAll, fetchAll]);

  return {
    data,
    item,
    loading,
    error,
    execute,
    fetchListWith,
    mutateItemWith,
    appendCreatedWith,
    ...(canGetAll ? { fetchAll } : {}),
    ...(canGetById ? { fetchOne } : {}),
    ...(canCreate ? { create } : {}),
    ...(canUpdate ? { update } : {}),
    ...(canDelete ? { remove } : {}),
    ...(canRestore ? { restaurar } : {}),
  };
}

/**
 * Extiende un hook CRUD con subestados de estructura, dependencias y activación según capacidades del servicio.
 * @param {object} service Servicio del recurso.
 * @param {ReturnType<typeof useCrud>} crud Instancia devuelta por useCrud.
 */
export function useResourceExtras(service, crud) {
  const [estructura, setEstructura] = useState(null);
  const [dependencias, setDependencias] = useState(null);
  const { execute, mutateItemWith } = crud;

  const hasEstructura = typeof service?.getEstructura === "function";
  const hasDependencias = typeof service?.getDependencias === "function";
  const hasActivar = typeof service?.activar === "function";
  const hasDesactivar = typeof service?.desactivar === "function";

  const fetchEstructura = useCallback(
    (id, options = {}) =>
      execute(async (signal) => {
        const result = await service.getEstructura(id, { ...options, signal });
        setEstructura(result);
        return result;
      }, options),
    [execute, service],
  );

  const fetchDependencias = useCallback(
    (id, options = {}) =>
      execute(async (signal) => {
        const result = await service.getDependencias(id, { ...options, signal });
        setDependencias(result);
        return result;
      }, options),
    [execute, service],
  );

  const activar = useCallback(
    (id, options = {}) =>
      mutateItemWith(
        id,
        (signal) => service.activar(id, { ...options, signal }),
        options,
      ),
    [mutateItemWith, service],
  );

  const desactivar = useCallback(
    (id, options = {}) =>
      mutateItemWith(
        id,
        (signal) => service.desactivar(id, { ...options, signal }),
        options,
      ),
    [mutateItemWith, service],
  );

  return {
    ...(hasEstructura ? { estructura, fetchEstructura } : {}),
    ...(hasDependencias ? { dependencias, fetchDependencias } : {}),
    ...(hasActivar ? { activar } : {}),
    ...(hasDesactivar ? { desactivar } : {}),
  };
}
