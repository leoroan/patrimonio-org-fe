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
    <section className="space-y-4 py-8 text-center">
      <h1 className="text-4xl font-semibold">404</h1>
      <p className="text-muted">La página que buscás no existe.</p>
      <Link to="/" className="inline-block text-primary underline">
        Volver al inicio
      </Link>
    </section>
  );
}
