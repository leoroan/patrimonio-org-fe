import { Link } from "react-router";

export function Component() {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center justify-center py-16 text-center">
      <p className="text-5xl font-bold text-primary">403</p>
      <h1 className="mt-3 text-xl font-semibold text-on-surface">
        Acceso denegado
      </h1>
      <p className="mt-2 text-sm text-on-surface-variant">
        No tenés permisos suficientes para acceder a esta sección.
      </p>
      <Link
        to="/panel"
        className="mt-6 rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
      >
        Volver al panel
      </Link>
    </section>
  );
}
