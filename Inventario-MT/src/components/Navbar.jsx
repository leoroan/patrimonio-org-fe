// Barra superior accesible: marca de la organización y acciones de sesión.
import { Form, NavLink } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";

export default function Navbar() {
  const { isAuthenticated } = useAuth();

  function linkClass({ isActive }) {
    return `flex items-center gap-2 rounded border border-transparent px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-primary-container text-primary border-outline"
        : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
    }`;
  }

  return (
    <header className="sticky top-0 z-10 shrink-0 border-b border-outline bg-surface">
      <nav
        aria-label="Navegación superior"
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3"
      >
        <NavLink
          to="/"
          end
          className="flex shrink-0 items-center gap-2 font-semibold text-primary"
        >
          <span
            aria-hidden="true"
            className="bi bi-building size-5 shrink-0 text-primary"
          ></span>
          {env.appName}
        </NavLink>
        <div className="flex flex-wrap items-center gap-3">
          {/* Enlaces de navegación visibles solo en móvil; en escritorio viven en el menú lateral. */}
          <div className="flex gap-2 md:hidden">
            <NavLink to="/" end className={linkClass}>
              Inicio
            </NavLink>
            <NavLink to="/about" className={linkClass}>
              Acerca de
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/panel" className={linkClass}>
                  Panel
                </NavLink>
                <NavLink to="/perfil" className={linkClass}>
                  Perfil
                </NavLink>
              </>
            ) : (
              <NavLink to="/login" className={linkClass}>
                Ingresar
              </NavLink>
            )}
          </div>
          <div className="ml-2 flex items-center gap-2">
            {isAuthenticated ? (
              <Form method="post" action="/logout">
                <button
                  type="submit"
                  className="h-10 rounded border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  Salir
                </button>
              </Form>
            ) : (
              <NavLink
                to="/login"
                className="h-10 rounded border border-outline bg-primary px-4 py-2 text-xs font-medium text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Ingresar
              </NavLink>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
