// Navegación principal accesible con enlaces públicos y acciones según el estado de sesión.
import { Form, NavLink } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";

// Muestra un único enlace de autenticación según la sesión verificada por el loader raíz.
export default function Navbar() {
  const { isAuthenticated } = useAuth();

  // Un estilo activo sencillo mejora la orientación sin fijar el diseño visual futuro.
  function linkClass({ isActive }) {
    return `rounded px-2 py-1 hover:underline ${isActive ? "font-semibold text-primary" : "text-text"}`;
  }

  return (
    <header className="border-b border-border bg-surface">
      <nav
        aria-label="Navegación principal"
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4"
      >
        <NavLink to="/" end className="font-semibold text-primary">
          {env.appName}
        </NavLink>
        <div className="flex flex-wrap items-center gap-3">
          <NavLink to="/" end className={linkClass}>
            Inicio
          </NavLink>
          <NavLink to="/about" className={linkClass}>
            Acerca de
          </NavLink>
          {isAuthenticated ? (
            <>
              <NavLink to="/perfil" className={linkClass}>
                Perfil
              </NavLink>
              <Form method="post" action="/logout">
                <button
                  type="submit"
                  className="rounded border border-border px-3 py-1 text-text hover:bg-primary hover:text-white"
                >
                  Salir
                </button>
              </Form>
            </>
          ) : (
            <NavLink to="/login" className={linkClass}>
              Ingresar
            </NavLink>
          )}
        </div>
      </nav>
    </header>
  );
}
