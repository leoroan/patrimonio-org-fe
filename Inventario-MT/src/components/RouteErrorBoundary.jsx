// ErrorBoundary reutilizable para loaders y acciones que fallan en rutas del router.
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

// Muestra un mensaje neutro sin filtrar detalles internos del servidor.
export default function RouteErrorBoundary() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const message =
    isRouteErrorResponse(error) && error.status === 404
      ? "La página que buscás no existe."
      : "No pudimos completar la solicitud. Intentá nuevamente más tarde.";

  return (
    <section className="rounded border border-outline bg-surface p-6 mx-auto max-w-sm text-center">
      <h1 className="text-2xl font-semibold text-on-surface">{status}</h1>
      <p className="mt-2 text-sm text-on-surface-variant">{message}</p>
      <Link
        to="/"
        className="mt-4 inline-flex h-10 items-center justify-center rounded border border-primary bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        Volver al inicio
      </Link>
    </section>
  );
}
