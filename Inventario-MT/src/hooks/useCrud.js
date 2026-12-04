// Hook CRUD reutilizable: coordina estados de pantalla, paginación, caché en sessionStorage y cancelación al desmontar.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildCacheKey,
  getCached,
  invalidateResource,
  setCached,
} from "@/lib/sessionCache";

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

// Normaliza respuestas de colecciones (paginadas o noPagination) y conserva sus metadatos de paginación.
function normalizeList(result) {
  const payload = result?.payload ?? result;

  if (Array.isArray(payload)) {
    return { data: payload, pagination: null };
  }

  if (Array.isArray(payload?.data)) {
    return {
      data: payload.data,
      pagination: payload.pagination ?? null,
    };
  }

  if (Array.isArray(payload?.items)) {
    return {
      data: payload.items,
      pagination: payload.pagination ?? null,
    };
  }

  if (Array.isArray(payload?.rows)) {
    return {
      data: payload.rows,
      pagination: payload.pagination ?? null,
    };
  }

  return { data: [], pagination: null };
}

/**
 * Expone operaciones CRUD, paginación y caché en sessionStorage respetando las capacidades del servicio.
 * @param {object} service Servicio creado con createCrudService o compatible.
 * @param {{
 *   autoFetch?: boolean,
 *   fetchMethod?: string,
 *   cacheKey?: string | null,
 *   initialParams?: Record<string, unknown>,
 *   cache?: boolean,
 * }} options
 */
export function useCrud(
  service,
  {
    autoFetch = false,
    fetchMethod = "getAll",
    cacheKey,
    initialParams = {},
    cache = true,
  } = {},
) {
  const resolvedCacheKey =
    cacheKey !== undefined
      ? cacheKey
      : (service?.resourceName || service?.basePath || null);
  const cacheEnabled = Boolean(cache && resolvedCacheKey);

  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [params, setParams] = useState(() => ({ ...initialParams }));
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState(null);

  const paramsRef = useRef({ ...initialParams });
  const initialParamsRef = useRef({ ...initialParams });
  const requestsRef = useRef(new Set());
  const mountedRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);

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

  // Invalida todas las entradas de caché del recurso actual.
  const invalidateCache = useCallback(() => {
    if (resolvedCacheKey) {
      invalidateResource(resolvedCacheKey);
    }
  }, [resolvedCacheKey]);

  // Ejecuta una operación con señal propia y sincroniza los estados compartidos del hook.
  const runRequest = useCallback(async (operation, options = {}) => {
    const controller = new AbortController();
    const externalSignal = options.signal;
    const abortFromExternal = () => controller.abort();

    if (externalSignal?.aborted) {
      controller.abort();
    } else {
      externalSignal?.addEventListener("abort", abortFromExternal, {
        once: true,
      });
    }

    requestsRef.current.add(controller);

    if (mountedRef.current) {
      setMutating(true);
      if (!hasLoadedOnceRef.current && !options.silent) {
        setLoading(true);
      }
      setError(null);
    }

    try {
      const result = await operation(controller.signal);
      hasLoadedOnceRef.current = true;
      return result;
    } catch (requestError) {
      if (requestError?.name !== "AbortError" && mountedRef.current) {
        setError(requestError);
      }

      throw requestError;
    } finally {
      externalSignal?.removeEventListener("abort", abortFromExternal);
      requestsRef.current.delete(controller);

      if (mountedRef.current) {
        const hasPending = requestsRef.current.size > 0;
        setMutating(hasPending);
        if (!hasPending) {
          setLoading(false);
        }
      }
    }
  }, []);

  // Expone ejecución controlada con AbortSignal para endpoints personalizados de cada recurso.
  const execute = useCallback(
    (operationFn, options = {}) =>
      runRequest((signal) => operationFn(signal), options),
    [runRequest],
  );

  // Ejecuta una consulta de colección y sincroniza registros y metadatos de paginación.
  const fetchListWith = useCallback(
    (fetcherFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await fetcherFn(signal);
        const normalized = normalizeList(result);

        if (mountedRef.current) {
          setData(normalized.data);
          setPagination(normalized.pagination);
        }

        return result;
      }, options),
    [runRequest],
  );

  // Actualiza la lista desde caché o servidor, manteniendo sincronizados los parámetros activos.
  const fetchAll = useCallback(
    (overrideParams, options = {}) => {
      const { force = false, ...requestOptions } = options;
      const nextParams =
        overrideParams !== undefined
          ? { ...overrideParams }
          : { ...paramsRef.current };

      paramsRef.current = nextParams;
      if (mountedRef.current) {
        setParams(nextParams);
      }

      const fetcher = service?.[fetchMethod] ?? service?.getAll;
      if (typeof fetcher !== "function") {
        return Promise.resolve({ data: [], pagination: null });
      }

      const entryKey = cacheEnabled
        ? buildCacheKey(resolvedCacheKey, {
            __method: fetchMethod,
            ...nextParams,
          })
        : null;

      if (entryKey && !force) {
        const cached = getCached(entryKey);
        if (cached && typeof cached === "object" && Array.isArray(cached.data)) {
          hasLoadedOnceRef.current = true;
          if (mountedRef.current) {
            setData(cached.data);
            setPagination(cached.pagination ?? null);
            setError(null);
            setLoading(false);
          }
          return Promise.resolve(cached);
        }
      }

      return runRequest(async (signal) => {
        const result = await fetcher(nextParams, { ...requestOptions, signal });
        const normalized = normalizeList(result);

        if (entryKey) {
          setCached(entryKey, normalized, { resource: resolvedCacheKey });
        }

        if (mountedRef.current) {
          setData(normalized.data);
          setPagination(normalized.pagination);
        }

        return result;
      }, requestOptions);
    },
    [cacheEnabled, fetchMethod, resolvedCacheKey, runRequest, service],
  );

  // Refresca silenciosamente la colección usando los parámetros activos y omitiendo caché.
  const refreshList = useCallback(
    ({ force = true } = {}) => {
      const fetcher = service?.[fetchMethod] ?? service?.getAll;
      if (typeof fetcher === "function") {
        return fetchAll(paramsRef.current, { force, silent: true }).catch(
          () => {},
        );
      }
      return Promise.resolve();
    },
    [fetchAll, fetchMethod, service],
  );

  // Helpers ergonómicos de paginación, orden y filtros.
  const setPage = useCallback(
    (page, options = {}) =>
      fetchAll({ ...paramsRef.current, page }, options),
    [fetchAll],
  );

  const setLimit = useCallback(
    (limit, options = {}) =>
      fetchAll({ ...paramsRef.current, limit, page: 1 }, options),
    [fetchAll],
  );

  const setOrder = useCallback(
    (order, direction, options = {}) =>
      fetchAll({ ...paramsRef.current, order, direction, page: 1 }, options),
    [fetchAll],
  );

  const setFilters = useCallback(
    (newFilters = {}, options = {}) =>
      fetchAll({ ...paramsRef.current, ...newFilters, page: 1 }, options),
    [fetchAll],
  );

  const resetParams = useCallback(
    (options = {}) => fetchAll({ ...initialParamsRef.current }, options),
    [fetchAll],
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
            current && String(getItemId(current)) === String(id)
              ? result
              : current,
          );
        }

        invalidateCache();
        await refreshList({ force: true });
        return result;
      }, options),
    [invalidateCache, refreshList, runRequest],
  );

  // Agrega un registro creado por una subruta jerárquica del mismo tipo de colección.
  const appendCreatedWith = useCallback(
    (creatorFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await creatorFn(signal);

        if (mountedRef.current && hasEntityId(result)) {
          setData((current) => [...current, result]);
        }

        invalidateCache();
        return result;
      }, options),
    [invalidateCache, runRequest],
  );

  // Carga un registro y lo deja disponible como item seleccionado.
  const fetchOne = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.getById(id, { ...options, signal });

        if (mountedRef.current) {
          setItem(result);
        }

        return result;
      }, options),
    [runRequest, service],
  );

  // Crea un registro y sincroniza la colección con el servidor.
  const create = useCallback(
    (payload, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.create(payload, { ...options, signal });

        if (mountedRef.current && result != null) {
          setData((current) => [...current, result]);
        }

        invalidateCache();
        await refreshList({ force: true });
        return result;
      }, options),
    [invalidateCache, refreshList, runRequest, service],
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

  // Elimina el elemento local después de desactivarlo (si aplica) y confirmar la baja en el servidor.
  const remove = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        if (typeof service?.desactivar === "function") {
          await service
            .desactivar(id, { ...options, signal })
            .catch(() => {});
        }

        const result = await service.remove(id, { ...options, signal });

        if (mountedRef.current) {
          setData((current) =>
            current.filter((entry) => String(getItemId(entry)) !== String(id)),
          );

          setItem((current) =>
            current && String(getItemId(current)) === String(id)
              ? null
              : current,
          );
        }

        invalidateCache();
        await refreshList({ force: true });
        return result;
      }, options),
    [invalidateCache, refreshList, runRequest, service],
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
            current && String(getItemId(current)) === String(id)
              ? result
              : current,
          );
        }

        invalidateCache();
        await refreshList({ force: true });
        return result;
      }, options),
    [invalidateCache, refreshList, runRequest, service],
  );

  // La carga automática es optativa y respeta el método de consulta y parámetros iniciales.
  useEffect(() => {
    if (!autoFetch) return;
    fetchAll(paramsRef.current).catch(() => {});
  }, [autoFetch, fetchAll]);

  return {
    data,
    pagination,
    params,
    item,
    loading,
    mutating,
    error,
    execute,
    fetchListWith,
    mutateItemWith,
    appendCreatedWith,
    refreshList,
    setPage,
    setLimit,
    setOrder,
    setFilters,
    resetParams,
    invalidateCache,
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
        const result = await service.getDependencias(id, {
          ...options,
          signal,
        });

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
