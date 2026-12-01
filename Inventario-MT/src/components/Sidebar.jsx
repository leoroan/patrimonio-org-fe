// Menú lateral fijo (escritorio). Contiene la marca y la navegación principal.
// Oculto en móvil: la Navbar asume los enlaces en pantallas pequeñas.
import { Form, NavLink } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";

export default function Sidebar() {
  const { isAuthenticated } = useAuth();

  function linkClass({ isActive }) {
    return `flex items-center gap-3 rounded border border-transparent px-4 py-3 text-sm font-medium transition-colors ${
      isActive
        ? "bg-primary-container text-primary border-outline"
        : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
    }`;
  }

  return (
    <aside
      aria-label="Navegación lateral"
      className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col bg-surface border-r border-outline hidden md:flex"
    >
      <div className="flex items-center gap-2 rounded bg-primary px-5 py-4 text-sm font-semibold text-on-primary">
        <span aria-hidden="true" className="shrink-0 size-5 text-white bi bi-building"></span>
        {env.appName}
      </div>
      <nav className="flex-1 px-3 space-y-1" aria-label="Menú principal">
        <NavLink to="/" end className={linkClass}>
          <span aria-hidden="true" className="shrink-0 size-5 bi bi-house-fill"></span>
          Inicio
        </NavLink>
        <NavLink to="/about" className={linkClass}>
          <span aria-hidden="true" className="shrink-0 size-5 bi bi-info-circle-fill"></span>
          Acerca de
        </NavLink>
        {isAuthenticated ? (
          <>
            <NavLink to="/perfil" className={linkClass}>
              <span aria-hidden="true" className="shrink-0 size-5 bi bi-person-fill"></span>
              Perfil
            </NavLink>
            <Form method="post" action="/logout">
              <button
                type="submit"
                className="mt-3 w-full rounded border border-outline bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <span aria-hidden="true" className="shrink-0 size-5 bi bi-box-arrow-right"></span>
                Salir
              </button>
            </Form>
          </>
        ) : (
          <NavLink to="/login" className={linkClass}>
            <span aria-hidden="true" className="shrink-0 size-5 bi bi-box-arrow-in-right"></span>
            Ingresar
          </NavLink>
        )}
      </nav>
    </aside>
  );
}
