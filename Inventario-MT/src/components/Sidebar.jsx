// Menú lateral fijo (escritorio): agrupa la navegación protegida según los 5 subdominios del sistema.
import { Form, NavLink } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";

const SUBDOMAIN_GROUPS = Object.freeze([
  {
    label: "Organización",
    links: [
      { to: "/organizacion/empresas", label: "Empresas" },
      { to: "/organizacion/direcciones", label: "Direcciones" },
      { to: "/organizacion/empleados", label: "Empleados" },
    ],
  },
  {
    label: "Infraestructura",
    links: [
      { to: "/infraestructura/edificios", label: "Edificios" },
      { to: "/infraestructura/ubicaciones", label: "Ubicaciones" },
    ],
  },
  {
    label: "Inventario",
    links: [
      { to: "/inventario/categorias", label: "Categorías de bien" },
      { to: "/inventario/bienes", label: "Bienes patrimoniales" },
      { to: "/inventario/operaciones", label: "Operaciones vigentes" },
    ],
  },
  {
    label: "Trazabilidad",
    links: [
      { to: "/trazabilidad/remitos", label: "Remitos" },
      { to: "/trazabilidad/movimientos", label: "Movimientos" },
    ],
  },
  {
    label: "Acceso y auditoría",
    links: [
      { to: "/acceso/usuarios", label: "Usuarios" },
      { to: "/acceso/roles", label: "Roles y permisos" },
      { to: "/acceso/auditoria", label: "Auditoría" },
    ],
  },
]);

export default function Sidebar() {
  const { isAuthenticated } = useAuth();

  function linkClass({ isActive }) {
    return `flex items-center gap-2 rounded border border-transparent px-3 py-2 text-xs font-medium transition-colors ${
      isActive
        ? "bg-primary-container text-primary border-outline"
        : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
    }`;
  }

  return (
    <aside
      aria-label="Navegación lateral"
      className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-outline bg-surface md:flex"
    >
      <div className="flex items-center gap-2 bg-primary px-5 py-4 text-sm font-semibold text-on-primary">
        <span aria-hidden="true" className="bi bi-building size-5 shrink-0 text-white" />
        {env.appName}
      </div>

      <nav
        className="flex-1 space-y-3 overflow-y-auto px-3 py-3"
        aria-label="Menú principal"
      >
        <div className="space-y-1">
          <NavLink to="/" end className={linkClass}>
            <span aria-hidden="true" className="bi bi-house-fill shrink-0" />
            Inicio
          </NavLink>
          <NavLink to="/about" className={linkClass}>
            <span aria-hidden="true" className="bi bi-info-circle-fill shrink-0" />
            Acerca de
          </NavLink>
        </div>

        {isAuthenticated ? (
          <>
            <div className="space-y-1 border-t border-outline-variant pt-2">
              <NavLink to="/panel" className={linkClass}>
                <span aria-hidden="true" className="bi bi-grid-fill shrink-0" />
                Panel de dominio
              </NavLink>
              <NavLink to="/perfil" className={linkClass}>
                <span aria-hidden="true" className="bi bi-person-fill shrink-0" />
                Perfil
              </NavLink>
            </div>

            {SUBDOMAIN_GROUPS.map((group) => (
              <div
                key={group.label}
                className="space-y-1 border-t border-outline-variant pt-2"
              >
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  {group.label}
                </p>
                {group.links.map((item) => (
                  <NavLink key={item.to} to={item.to} className={linkClass}>
                    {item.label}
                  </NavLink>
                ))}
              </div>
            ))}

            <div className="border-t border-outline-variant pt-2">
              <Form method="post" action="/logout">
                <button
                  type="submit"
                  className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <span
                    aria-hidden="true"
                    className="bi bi-box-arrow-right mr-1.5"
                  />
                  Salir
                </button>
              </Form>
            </div>
          </>
        ) : (
          <div className="border-t border-outline-variant pt-2">
            <NavLink to="/login" className={linkClass}>
              <span aria-hidden="true" className="bi bi-box-arrow-in-right shrink-0" />
              Ingresar
            </NavLink>
          </div>
        )}
      </nav>
    </aside>
  );
}
