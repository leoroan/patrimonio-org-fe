// Cliente centralizado de TanStack Query y fábrica de query keys por recurso.
import { QueryClient } from "@tanstack/react-query";

function normalizeResource(resource) {
  return String(resource ?? "").replace(/^\/+|\/+$/g, "");
}

/**
 * Instancia singleton de QueryClient compartida por toda la SPA.
 * - staleTime: 2 minutos (equilibrio entre frescura y ahorro de requests en vistas administrativas).
 * - gcTime: 10 minutos (conserva datos inactivos en memoria para navegación rápida).
 * - refetchOnWindowFocus: false (evita recargas sorpresivas al cambiar de pestaña en formularios).
 * - retry: no reintenta errores 4xx del cliente; reintenta hasta 1 vez en errores de red o 5xx.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      gcTime: 1000 * 60 * 10,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const status = error?.status;
        if (typeof status === "number" && status >= 400 && status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

/**
 * Fábrica centralizada de query keys para garantizar consistencia e invalidación jerárquica.
 */
export const queryKeys = {
  all: (resource) => [normalizeResource(resource)],
  lists: (resource) => [normalizeResource(resource), "list"],
  list: (resource, params = {}, fetchMethod = "getAll") => [
    normalizeResource(resource),
    "list",
    fetchMethod,
    params,
  ],
  details: (resource) => [normalizeResource(resource), "detail"],
  detail: (resource, id) => [normalizeResource(resource), "detail", String(id)],
  custom: (resource, name, params) =>
    params !== undefined
      ? [normalizeResource(resource), "custom", name, params]
      : [normalizeResource(resource), "custom", name],
  perfil: () => ["usuario", "perfil"],
};
