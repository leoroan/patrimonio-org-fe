// Fábrica de servicios REST: cada recurso comparte rutas y comportamiento CRUD predecibles.
import { api } from "@/lib/apiClient";

const RAW_BOOLEAN_QUERY_KEYS = new Set(["noPagination", "paranoid"]);

/**
 * Convierte filtros planos a query string y admite varios valores para una misma clave.
 * Los filtros booleanos de columnas (ej. activo, vigente) se serializan como 1/0 para MySQL/Sequelize,
 * mientras que las opciones de control de findAll (noPagination, paranoid) conservan true/false.
 * @param {Record<string, unknown>|URLSearchParams} params
 * @returns {string}
 */
export function serializeParams(params = {}) {
  if (!params) return "";
  const search = new URLSearchParams();
  const entries =
    params instanceof URLSearchParams ? params.entries() : Object.entries(params);

  for (const [key, value] of entries) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      value.forEach((entry) => search.append(key, String(entry)));
    } else if (typeof value === "boolean") {
      search.set(
        key,
        RAW_BOOLEAN_QUERY_KEYS.has(key) ? String(value) : value ? "1" : "0",
      );
    } else if (typeof value === "object") {
      search.set(key, JSON.stringify(value));
    } else {
      search.set(key, String(value));
    }
  }

  const query = search.toString();
  return query ? `?${query}` : "";
}

/**
 * Crea operaciones para una colección sin duplicar la construcción de rutas HTTP.
 * @param {string} resourcePath Ruta del recurso relativa a la base de API.
 * @param {{canCreate?: boolean, canUpdate?: boolean, canDelete?: boolean, paranoid?: boolean}} capabilities
 * @returns {Record<string, Function>}
 */
export function createCrudService(
  resourcePath,
  {
    canCreate = true,
    canUpdate = true,
    canDelete = true,
    paranoid = false,
  } = {},
) {
  const cleanResource = String(resourcePath).replace(/^\/+|\/+$/g, "");
  const collectionPath = `/${cleanResource}`;

  // Lee la colección con filtros opcionales y permite cancelar la solicitud.
  function getAll(params = {}, options = {}) {
    return api.get(`${collectionPath}${serializeParams(params)}`, options);
  }

  // Lee un elemento usando su identificador codificado para la ruta.
  function getById(id, options = {}) {
    return api.get(`${collectionPath}/${encodeURIComponent(id)}`, options);
  }

  // Envía un elemento nuevo al endpoint institucional POST /:recurso/nuevo.
  function create(data, options = {}) {
    return api.post(`${collectionPath}/nuevo`, data, options);
  }

  // Actualiza un elemento existente con PUT.
  function update(id, data, options = {}) {
    return api.put(`${collectionPath}/${encodeURIComponent(id)}`, data, options);
  }

  // Elimina un elemento de la colección (baja física o lógica según configuración del modelo).
  function remove(id, options = {}) {
    return api.delete(`${collectionPath}/${encodeURIComponent(id)}`, options);
  }

  // Restaura un registro eliminado lógicamente en recursos con borrado suave (paranoid).
  function restaurar(id, options = {}) {
    return api.put(
      `${collectionPath}/restaurar/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  return {
    resourceName: cleanResource,
    basePath: collectionPath,
    getAll,
    getById,
    ...(canCreate ? { create } : {}),
    ...(canUpdate ? { update } : {}),
    ...(canDelete ? { remove } : {}),
    ...(paranoid ? { restaurar } : {}),
  };
}
