// Barra superior accesible: botón hamburguesa y marca en móvil/tablet, y acciones de sesión.
import { Form, NavLink } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";
import { ModeSelector } from "@/features/ui-mode";
import AccessibilityMenu from "@/components/AccessibilityMenu";

export default function Navbar({ onOpenMenu }) {
  const { isAuthenticated } = useAuth();

  return (
    <header className="sticky top-0 z-10 shrink-0 border-b border-outline bg-surface">
      <nav
        aria-label="Navegación superior"
        className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 lg:justify-end"
      >
        <div className="flex items-center gap-3 lg:hidden">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Abrir menú"
            className="flex h-10 w-10 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <span aria-hidden="true" className="bi bi-list text-xl leading-none" />
          </button>
          <NavLink
            to="/"
            end
            className="flex shrink-0 items-center gap-2 font-semibold text-primary"
          >
            <span
              aria-hidden="true"
              className="bi bi-building size-5 shrink-0 text-primary"
            />
            {env.appName}
          </NavLink>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated && <ModeSelector />}
          <AccessibilityMenu />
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
      </nav>
    </header>
  );
}
