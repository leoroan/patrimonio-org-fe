// Página pública inicial: explica el propósito de esta base sin depender de un backend externo.
import { Link } from "react-router";

export function Component() {
  return (
    <section className="space-y-5">
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">
        Aplicación de ejemplo
      </p>
      <h1 className="text-3xl font-semibold">Bienvenido</h1>
      <p className="max-w-2xl text-muted">
        Esta base incluye una vista pública y una sección protegida que consulta
        la sesión directamente al backend.
      </p>
      <Link
        to="/about"
        className="inline-flex rounded bg-primary px-4 py-2 text-white hover:opacity-90"
      >
        Conocer más
      </Link>
    </section>
  );
}
