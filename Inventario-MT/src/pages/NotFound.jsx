// Página 404 para rutas desconocidas; los errores de loaders usan el límite compartido.
import { Link } from "react-router";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";

// React Router puede usar el mismo límite de errores en una ruta cargada de forma diferida.
export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

// Una ruta comodín usa la misma pantalla sin depender de un error arrojado por el router.
export function Component() {
  return (
    <section className="rounded border border-outline bg-surface p-6 mx-auto mt-8 max-w-sm text-center">
      <h1 className="text-2xl font-semibold text-on-surface">404</h1>
      <p className="mt-2 text-sm text-on-surface-variant">
        La página que buscás no existe.
      </p>
      <Link
        to="/"
        className="mt-4 inline-flex h-10 items-center justify-center rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        Volver al inicio
      </Link>
    </section>
  );
}
