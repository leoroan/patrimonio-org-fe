// Página pública inicial: explica el propósito de esta base sin depender de un backend externo.
import { Link } from "react-router";

export function Component() {
  return (
    <section className="space-y-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">
        Inventario MT
      </p>
      <h1 className="text-3xl font-semibold text-on-surface">Bienvenido</h1>
      <p className="max-w-2xl text-sm text-on-surface-variant">
        Esta base incluye una vista pública y una sección protegida que organiza
        los cinco subdominios patrimoniales y sus veintiséis recursos.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/panel"
          className="inline-flex h-10 items-center justify-center rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Ir al panel de dominio
        </Link>
        <Link
          to="/about"
          className="inline-flex h-10 items-center justify-center rounded border border-outline bg-surface px-4 text-xs font-semibold text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Conocer más
        </Link>
      </div>
    </section>
  );
}
