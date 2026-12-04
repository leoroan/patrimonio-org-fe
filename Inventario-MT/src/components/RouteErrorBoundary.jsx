// ErrorBoundary reutilizable para loaders y acciones que fallan en rutas del router.
import { useState } from "react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { ApiError } from "@/lib/apiClient";
import { queryClient } from "@/lib/queryClient";
import { authService } from "@/services/authService";

// Muestra un mensaje neutro y ofrece una salida segura (inicio o cerrar sesión) para evitar bloqueos.
export default function RouteErrorBoundary() {
  const error = useRouteError();
  const [loggingOut, setLoggingOut] = useState(false);

  const status = isRouteErrorResponse(error)
    ? error.status
    : error instanceof ApiError && error.status
      ? error.status
      : 500;

  let message =
    "No pudimos completar la solicitud. Intentá nuevamente más tarde.";
  if (status === 404) {
    message = "La página que buscás no existe.";
  } else if (status === 403) {
    message = "No tenés permisos suficientes para acceder a este recurso.";
  } else if (status === 401) {
    message = "Tu sesión expiró o no es válida. Volvé a iniciar sesión.";
  }

  async function handleSafeLogout() {
    setLoggingOut(true);
    try {
      await authService.logout();
    } catch {
      // Aunque falle el endpoint, limpiamos caché local y redirigimos a login.
    } finally {
      queryClient.clear();
      window.location.assign("/login");
    }
  }

  return (
    <section className="mx-auto my-12 max-w-md rounded-xl border border-outline-variant bg-surface p-6 text-center shadow-sm">
      <h1 className="text-3xl font-semibold text-on-surface">{status}</h1>
      <p className="mt-2 text-sm text-on-surface-variant">{message}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-primary bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Volver al inicio
        </Link>
        <button
          type="button"
          onClick={handleSafeLogout}
          disabled={loggingOut}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-outline bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-60"
        >
          {loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
        </button>
      </div>
    </section>
  );
}
