// Hook CRUD reutilizable: coordina estados de pantalla, paginación y caché en memoria con TanStack Query.
import { useCallback, useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";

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

function toQueryKey(entry) {
  if (Array.isArray(entry)) return entry;
  return queryKeys.all(entry);
}

/**
 * Expone operaciones CRUD, paginación y caché reactiva con TanStack Query respetando las capacidades del servicio.
 * @param {object} service Servicio creado con createCrudService o compatible.
 * @param {{
 *   autoFetch?: boolean,
 *   fetchMethod?: string,
 *   cacheKey?: string | null,
 *   initialParams?: Record<string, unknown>,
 *   cache?: boolean,
 *   invalidateKeys?: Array<string | unknown[]>,
 *   staleTime?: number,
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
    invalidateKeys = [],
    staleTime,
  } = {},
) {
  const queryClient = useQueryClient();

  const resolvedCacheKey =
    cacheKey !== undefined
      ? cacheKey
      : (service?.resourceName || service?.basePath || null);
  const cacheEnabled = Boolean(cache && resolvedCacheKey);

  const [params, setParams] = useState(() => ({ ...initialParams }));
  // autoFetch es reactivo: si pasa de false a true (ej. al abrir un formulario) la query se habilita.
  const [manualEnabled, setListEnabled] = useState(false);
  const listEnabled = Boolean(autoFetch) || manualEnabled;
  const [customList, setCustomList] = useState(null);
  const [item, setItem] = useState(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [requestError, setRequestError] = useState(null);

  const paramsRef = useRef({ ...initialParams });
  const initialParamsRef = useRef({ ...initialParams });
  const invalidateKeysRef = useRef(invalidateKeys);
  useEffect(() => {
    invalidateKeysRef.current = invalidateKeys;
  }, [invalidateKeys]);
  const requestsRef = useRef(new Set());
  const mountedRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);

  const canGetAll = typeof service?.getAll === "function";
  const canGetById = typeof service?.getById === "function";
  const canCreate = typeof service?.create === "function";
  const canUpdate = typeof service?.update === "function";
  const canDelete = typeof service?.remove === "function";
  const canRestore = typeof service?.restaurar === "function";

  const listFetcher = service?.[fetchMethod] ?? service?.getAll;
  const canFetchList = typeof listFetcher === "function";

  const listQueryKey = resolvedCacheKey
    ? queryKeys.list(resolvedCacheKey, params, fetchMethod)
    : ["__ephemeral__", fetchMethod, params];

  const listQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: async ({ signal }) => {
      if (typeof listFetcher !== "function") {
        return { data: [], pagination: null };
      }
      const result = await listFetcher(params, { signal });
      hasLoadedOnceRef.current = true;
      return normalizeList(result);
    },
    enabled: Boolean(listEnabled && canFetchList),
    placeholderData: keepPreviousData,
    staleTime: cacheEnabled ? staleTime : 0,
    gcTime: cacheEnabled ? undefined : 0,
  });

  // Al desmontar, aborta cada petición manual pendiente para evitar trabajo y actualizaciones tardías.
  useEffect(() => {
    const pendingRequests = requestsRef.current;
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      pendingRequests.forEach((controller) => controller.abort());
      pendingRequests.clear();
    };
  }, []);

  // Invalida todas las queries del recurso actual y cualquier recurso relacionado configurado.
  const invalidateCache = useCallback(
    (extraKeys = []) => {
      const targets = [];

      if (resolvedCacheKey) {
        targets.push(queryKeys.all(resolvedCacheKey));
      }

      const configured = Array.isArray(invalidateKeysRef.current)
        ? invalidateKeysRef.current
        : [invalidateKeysRef.current];
      const additional = Array.isArray(extraKeys) ? extraKeys : [extraKeys];

      for (const key of [...configured, ...additional]) {
        if (key) {
          targets.push(toQueryKey(key));
        }
      }

      if (targets.length === 0) return Promise.resolve();

      return Promise.all(
        targets.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
    [queryClient, resolvedCacheKey],
  );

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
        setRequestLoading(true);
      }
      setRequestError(null);
    }

    try {
      const result = await operation(controller.signal);
      hasLoadedOnceRef.current = true;
      return result;
    } catch (err) {
      if (err?.name !== "AbortError" && mountedRef.current) {
        setRequestError(err);
      }

      throw err;
    } finally {
      externalSignal?.removeEventListener("abort", abortFromExternal);
      requestsRef.current.delete(controller);

      if (mountedRef.current) {
        const hasPending = requestsRef.current.size > 0;
        setMutating(hasPending);
        if (!hasPending) {
          setRequestLoading(false);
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

  // Ejecuta una consulta de colección personalizada y sincroniza registros y metadatos de paginación.
  const fetchListWith = useCallback(
    (fetcherFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await fetcherFn(signal);
        const normalized = normalizeList(result);

        if (mountedRef.current) {
          setCustomList(normalized);
        }

        return result;
      }, options),
    [runRequest],
  );

  // Actualiza la lista desde caché de TanStack Query o servidor, manteniendo sincronizados los parámetros activos.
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
        setCustomList(null);
        setListEnabled(true);
      }

      const fetcher = service?.[fetchMethod] ?? service?.getAll;
      if (typeof fetcher !== "function") {
        return Promise.resolve({ data: [], pagination: null });
      }

      const nextKey = resolvedCacheKey
        ? queryKeys.list(resolvedCacheKey, nextParams, fetchMethod)
        : ["__ephemeral__", fetchMethod, nextParams];

      return queryClient.fetchQuery({
        queryKey: nextKey,
        queryFn: async ({ signal }) => {
          const result = await fetcher(nextParams, { ...requestOptions, signal });
          hasLoadedOnceRef.current = true;
          return normalizeList(result);
        },
        staleTime: force || !cacheEnabled ? 0 : undefined,
        gcTime: cacheEnabled ? undefined : 0,
      });
    },
    [cacheEnabled, fetchMethod, queryClient, resolvedCacheKey, service],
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

  // Ejecuta una mutación puntual sobre un registro, sincroniza estado local e invalida caché del recurso.
  const mutateItemWith = useCallback(
    (id, mutatorFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await mutatorFn(signal);

        if (mountedRef.current && hasEntityId(result)) {
          setCustomList((current) =>
            current
              ? {
                  ...current,
                  data: current.data.map((entry) =>
                    String(getItemId(entry)) === String(id) ? result : entry,
                  ),
                }
              : current,
          );

          setItem((current) =>
            current && String(getItemId(current)) === String(id)
              ? result
              : current,
          );
        }

        await invalidateCache(options.invalidateKeys);
        return result;
      }, options),
    [invalidateCache, runRequest],
  );

  // Agrega un registro creado por una subruta jerárquica del mismo tipo de colección e invalida caché.
  const appendCreatedWith = useCallback(
    (creatorFn, options = {}) =>
      runRequest(async (signal) => {
        const result = await creatorFn(signal);

        if (mountedRef.current && hasEntityId(result)) {
          setCustomList((current) =>
            current ? { ...current, data: [...current.data, result] } : current,
          );
        }

        await invalidateCache(options.invalidateKeys);
        return result;
      }, options),
    [invalidateCache, runRequest],
  );

  // Carga un registro (cacheado por detail query key) y lo deja disponible como item seleccionado.
  const fetchOne = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const { force = false, ...requestOptions } = options;
        let result;

        if (resolvedCacheKey) {
          result = await queryClient.fetchQuery({
            queryKey: queryKeys.detail(resolvedCacheKey, id),
            queryFn: ({ signal: querySignal }) =>
              service.getById(id, { ...requestOptions, signal: querySignal }),
            staleTime: force || !cacheEnabled ? 0 : undefined,
            gcTime: cacheEnabled ? undefined : 0,
          });
        } else {
          result = await service.getById(id, { ...requestOptions, signal });
        }

        if (mountedRef.current) {
          setItem(result);
        }

        return result;
      }, options),
    [cacheEnabled, queryClient, resolvedCacheKey, runRequest, service],
  );

  // Crea un registro e invalida la caché del recurso para sincronizar la colección con el servidor.
  const create = useCallback(
    (payload, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.create(payload, { ...options, signal });

        if (mountedRef.current && result != null) {
          setCustomList((current) =>
            current ? { ...current, data: [...current.data, result] } : current,
          );
        }

        await invalidateCache(options.invalidateKeys);
        return result;
      }, options),
    [invalidateCache, runRequest, service],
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

  // Elimina el elemento local después de desactivarlo (si aplica), confirma la baja e invalida caché.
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
          setCustomList((current) =>
            current
              ? {
                  ...current,
                  data: current.data.filter(
                    (entry) => String(getItemId(entry)) !== String(id),
                  ),
                }
              : current,
          );

          setItem((current) =>
            current && String(getItemId(current)) === String(id)
              ? null
              : current,
          );
        }

        await invalidateCache(options.invalidateKeys);
        return result;
      }, options),
    [invalidateCache, runRequest, service],
  );

  // Restaura un elemento eliminado lógicamente, sincroniza estado local e invalida caché.
  const restaurar = useCallback(
    (id, options = {}) =>
      runRequest(async (signal) => {
        const result = await service.restaurar(id, { ...options, signal });

        if (mountedRef.current && hasEntityId(result)) {
          setCustomList((current) => {
            if (!current) return current;
            const exists = current.data.some(
              (entry) => String(getItemId(entry)) === String(id),
            );
            return {
              ...current,
              data: exists
                ? current.data.map((entry) =>
                    String(getItemId(entry)) === String(id) ? result : entry,
                  )
                : [...current.data, result],
            };
          });

          setItem((current) =>
            current && String(getItemId(current)) === String(id)
              ? result
              : current,
          );
        }

        await invalidateCache(options.invalidateKeys);
        return result;
      }, options),
    [invalidateCache, runRequest, service],
  );

  const data =
    customList !== null ? customList.data : (listQuery.data?.data ?? []);
  const pagination =
    customList !== null
      ? customList.pagination
      : (listQuery.data?.pagination ?? null);
  const loading = requestLoading || listQuery.isLoading;
  const error = requestError ?? listQuery.error ?? null;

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
  const queryClient = useQueryClient();
  const [estructura, setEstructura] = useState(null);
  const [dependencias, setDependencias] = useState(null);

  const { execute, mutateItemWith } = crud;
  const resourceKey = service?.resourceName || service?.basePath || null;

  const hasEstructura = typeof service?.getEstructura === "function";
  const hasDependencias = typeof service?.getDependencias === "function";
  const hasActivar = typeof service?.activar === "function";
  const hasDesactivar = typeof service?.desactivar === "function";

  const fetchEstructura = useCallback(
    (id, options = {}) =>
      execute(async (signal) => {
        const { force = false, ...requestOptions } = options;
        const result = resourceKey
          ? await queryClient.fetchQuery({
              queryKey: queryKeys.custom(resourceKey, "estructura", String(id)),
              queryFn: ({ signal: querySignal }) =>
                service.getEstructura(id, {
                  ...requestOptions,
                  signal: querySignal,
                }),
              staleTime: force ? 0 : undefined,
            })
          : await service.getEstructura(id, { ...requestOptions, signal });
        setEstructura(result);
        return result;
      }, options),
    [execute, queryClient, resourceKey, service],
  );

  const fetchDependencias = useCallback(
    (id, options = {}) =>
      execute(async (signal) => {
        const { force = false, ...requestOptions } = options;
        const result = resourceKey
          ? await queryClient.fetchQuery({
              queryKey: queryKeys.custom(
                resourceKey,
                "dependencias",
                String(id),
              ),
              queryFn: ({ signal: querySignal }) =>
                service.getDependencias(id, {
                  ...requestOptions,
                  signal: querySignal,
                }),
              staleTime: force ? 0 : undefined,
            })
          : await service.getDependencias(id, { ...requestOptions, signal });

        setDependencias(result);
        return result;
      }, options),
    [execute, queryClient, resourceKey, service],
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
