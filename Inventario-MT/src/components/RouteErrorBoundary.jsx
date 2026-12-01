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
    <section className="space-y-4 py-8 text-center">
      <h1 className="text-4xl font-semibold">{status}</h1>
      <p className="text-muted">{message}</p>
      <Link to="/" className="inline-block text-primary underline">
        Volver al inicio
      </Link>
    </section>
  );
}
