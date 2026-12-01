// Fábrica de servicios REST: cada recurso comparte rutas y comportamiento CRUD predecibles.
import { api } from "@/lib/apiClient";

/**
 * Crea operaciones para una colección sin duplicar la construcción de rutas HTTP.
 * @param {string} resourcePath Ruta del recurso relativa a la base de API.
 * @returns {{getAll: Function, getById: Function, create: Function, update: Function, remove: Function}}
 */
export function createCrudService(resourcePath) {
  const collectionPath = `/${String(resourcePath).replace(/^\/+|\/+$/g, "")}`;

  // Convierte filtros planos a query string y admite varios valores para una misma clave.
  function serializeParams(params = {}) {
    const search = new URLSearchParams();
    const entries =
      params instanceof URLSearchParams ? params.entries() : Object.entries(params);

    for (const [key, value] of entries) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        value.forEach((entry) => search.append(key, String(entry)));
      } else if (typeof value === "object") {
        search.set(key, JSON.stringify(value));
      } else {
        search.set(key, String(value));
      }
    }

    const query = search.toString();
    return query ? `?${query}` : "";
  }

  // Lee la colección con filtros opcionales y permite cancelar la solicitud.
  function getAll(params = {}, options = {}) {
    return api.get(`${collectionPath}${serializeParams(params)}`, options);
  }

  // Lee un elemento usando su identificador codificado para la ruta.
  function getById(id, options = {}) {
    return api.get(`${collectionPath}/${encodeURIComponent(id)}`, options);
  }

  // Envía un elemento nuevo al recurso.
  function create(data, options = {}) {
    return api.post(collectionPath, data, options);
  }

  // Actualiza un elemento existente con PUT.
  function update(id, data, options = {}) {
    return api.put(`${collectionPath}/${encodeURIComponent(id)}`, data, options);
  }

  // Elimina un elemento de la colección.
  function remove(id, options = {}) {
    return api.delete(`${collectionPath}/${encodeURIComponent(id)}`, options);
  }

  return { getAll, getById, create, update, remove };
}
