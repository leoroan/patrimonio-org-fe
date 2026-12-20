// Menú lateral fijo (escritorio) y cajón deslizable (móvil/tablet): agrupa la navegación protegida según los subdominios del sistema.
import { useEffect } from "react";
import { Form, NavLink, useLocation, useNavigate } from "react-router";
import { env } from "@/lib/env";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { UI_MODES, useUiMode } from "@/features/ui-mode";

const SUBDOMAIN_GROUPS = Object.freeze([
  {
    label: "Organización",
    icon: "bi-diagram-3",
    links: [
      {
        to: "/organizacion/empresas",
        label: "Empresas",
        permiso: permiso(ACCIONES.VER, RECURSOS.EMPRESA),
      },
      {
        to: "/organizacion/direcciones",
        label: "Direcciones",
        permiso: permiso(ACCIONES.VER, RECURSOS.DIRECCION),
      },
      {
        to: "/organizacion/empleados",
        label: "Empleados",
        permiso: permiso(ACCIONES.VER, RECURSOS.EMPLEADO),
      },
    ],
  },
  {
    label: "Infraestructura",
    icon: "bi-building",
    links: [
      {
        to: "/infraestructura/edificios",
        label: "Edificios",
        permiso: permiso(ACCIONES.VER, RECURSOS.EDIFICIO),
      },
    ],
  },
  {
    label: "Inventario",
    icon: "bi-box-seam",
    links: [
      {
        to: "/inventario/categorias",
        label: "Categorías de bien",
        permiso: permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN),
      },
      {
        to: "/inventario/bienes",
        label: "Bienes patrimoniales",
        permiso: permiso(ACCIONES.VER, RECURSOS.BIEN),
      },
      {
        to: "/inventario/operaciones",
        label: "Operaciones vigentes",
        permiso: [
          permiso(ACCIONES.VER, RECURSOS.ASIGNACION),
          permiso(ACCIONES.VER, RECURSOS.AUTORIZACION_USO),
          permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN),
          permiso(ACCIONES.VER, RECURSOS.COMPONENTE_BIEN),
        ],
      },
    ],
  },
  {
    label: "Catálogo",
    icon: "bi-tags",
    links: [
      {
        to: "/catalogo/marcas",
        label: "Marcas",
        permiso: permiso(ACCIONES.VER, RECURSOS.MARCA),
      },
      {
        to: "/catalogo/modelos",
        label: "Modelos",
        permiso: permiso(ACCIONES.VER, RECURSOS.MODELO),
      },
    ],
  },
  {
    label: "Compras",
    icon: "bi-cart-check",
    links: [
      {
        to: "/compras/proveedores",
        label: "Proveedores",
        permiso: permiso(ACCIONES.VER, RECURSOS.PROVEEDOR),
      },
      {
        to: "/compras/ordenes-compra",
        label: "Órdenes de compra",
        permiso: permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA),
      },
    ],
  },
  {
    label: "Insumos",
    icon: "bi-droplet-half",
    links: [
      {
        to: "/insumos/catalogo",
        label: "Catálogo de insumos",
        permiso: permiso(ACCIONES.VER, RECURSOS.INSUMO),
      },
      {
        to: "/insumos/stock",
        label: "Stock de insumos",
        permiso: permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO),
      },
      {
        to: "/insumos/remitos",
        label: "Remitos de insumos",
        permiso: permiso(ACCIONES.VER, RECURSOS.REMITO_INSUMO),
      },
      {
        to: "/insumos/movimientos",
        label: "Movimientos de insumos",
        permiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_INSUMO),
      },
    ],
  },
  {
    label: "Trazabilidad",
    icon: "bi-arrow-left-right",
    links: [
      {
        to: "/trazabilidad/remitos",
        label: "Remitos",
        permiso: permiso(ACCIONES.VER, RECURSOS.REMITO),
      },
      {
        to: "/trazabilidad/movimientos",
        label: "Movimientos",
        permiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
      },
    ],
  },
  {
    label: "Acceso y auditoría",
    icon: "bi-shield-lock",
    links: [
      {
        to: "/acceso/usuarios",
        label: "Usuarios",
        permiso: permiso(ACCIONES.VER, RECURSOS.USUARIO),
      },
      {
        to: "/acceso/roles",
        label: "Roles y permisos",
        permiso: [
          permiso(ACCIONES.VER, RECURSOS.ROL),
          permiso(ACCIONES.VER, RECURSOS.PERMISO),
          permiso(ACCIONES.VER, RECURSOS.ROL_PERMISO),
        ],
      },
      {
        to: "/acceso/auditoria",
        label: "Auditoría",
        permiso: permiso(ACCIONES.VER, RECURSOS.AUDITORIA),
      },
    ],
  },
]);

export default function Sidebar({ mobileOpen = false, onClose }) {
  const { isAuthenticated, can } = useAuth();
  const {
    isEasyMode,
    visibleModules,
    activeWorkspace,
    availableWorkspaces,
    activeFocus,
    setActiveFocus,
    showFocusSwitcher,
    openCustomizer,
    setMode,
  } = useUiMode();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onClose]);

  function linkClass({ isActive }) {
    return `flex items-center gap-2 rounded border border-transparent px-3 py-2 text-xs font-medium transition-colors ${
      isActive
        ? "bg-primary-container text-primary border-outline"
        : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
    }`;
  }

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <aside
        aria-label="Navegación lateral"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-outline bg-surface transition-transform duration-200 ease-in-out lg:z-20 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 bg-primary px-5 py-4 text-sm font-semibold text-on-primary">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="bi bi-building size-5 shrink-0 text-white"
            />
            {env.appName}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="flex h-8 w-8 items-center justify-center rounded text-lg leading-none text-on-primary hover:bg-white/15 focus-ring focus-visible:ring-2 focus-visible:ring-white lg:hidden"
          >
            &times;
          </button>
        </div>

        <nav
          className="flex-1 space-y-3 overflow-y-auto px-3 py-3"
          aria-label="Menú principal"
        >
          {isAuthenticated && isEasyMode ? (
            <>
              <div className="rounded border border-outline-variant bg-surface-container-low p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <span
                      aria-hidden="true"
                      className="bi bi-lightning-charge"
                    />
                    <span>Vista Fácil</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      openCustomizer();
                    }}
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary-container focus-ring"
                  >
                    Personalizar
                  </button>
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-on-surface">
                  {activeWorkspace.shortLabel}
                </p>

                {showFocusSwitcher && (
                  <div
                    role="group"
                    aria-label="Cambiar foco de trabajo"
                    className="mt-2 flex flex-wrap gap-1 border-t border-outline-variant pt-2"
                  >
                    {availableWorkspaces.map((ws) => {
                      const isActive = ws.id === activeFocus;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setActiveFocus(ws.id)}
                          className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors focus-ring ${
                            isActive
                              ? "border-primary bg-primary text-on-primary"
                              : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                          }`}
                        >
                          <span>{ws.pillLabel ?? ws.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                {visibleModules.map((mod) => (
                  <NavLink
                    key={mod.id}
                    to={mod.to}
                    end={Boolean(mod.end)}
                    className={linkClass}
                    onClick={onClose}
                  >
                    <span
                      aria-hidden="true"
                      className={`bi ${mod.icon} shrink-0`}
                    />
                    <span>{mod.shortLabel}</span>
                  </NavLink>
                ))}
              </div>

              <div className="space-y-1 border-t border-outline-variant pt-2">
                <NavLink to="/perfil" className={linkClass} onClick={onClose}>
                  <span
                    aria-hidden="true"
                    className="bi bi-person-fill shrink-0"
                  />
                  <span>Mi perfil</span>
                </NavLink>
                <NavLink to="/about" className={linkClass} onClick={onClose}>
                  <span
                    aria-hidden="true"
                    className="bi bi-info-circle-fill shrink-0"
                  />
                  <span>Acerca de</span>
                </NavLink>
                <button
                  type="button"
                  onClick={() => {
                    setMode(UI_MODES.LEGACY);
                    onClose?.();
                    if (
                      location.pathname === "/" ||
                      location.pathname.startsWith("/facil")
                    ) {
                      navigate("/panel");
                    }
                  }}
                  className="flex w-full items-center gap-2 rounded border border-transparent px-3 py-2 text-left text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-primary focus-ring"
                >
                  <span aria-hidden="true" className="bi bi-grid shrink-0" />
                  <span>Ver menú clásico completo</span>
                </button>
              </div>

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
            <>
              <div className="space-y-1">
                <NavLink to="/" end className={linkClass} onClick={onClose}>
                  <span
                    aria-hidden="true"
                    className="bi bi-house-fill shrink-0"
                  />
                  Inicio
                </NavLink>
                <NavLink to="/about" className={linkClass} onClick={onClose}>
                  <span
                    aria-hidden="true"
                    className="bi bi-info-circle-fill shrink-0"
                  />
                  Acerca de
                </NavLink>
              </div>

              {isAuthenticated ? (
                <>
                  <div className="space-y-1 border-t border-outline-variant pt-2">
                    <NavLink
                      to="/panel"
                      className={linkClass}
                      onClick={onClose}
                    >
                      <span
                        aria-hidden="true"
                        className="bi bi-grid-fill shrink-0"
                      />
                      Panel de dominio
                    </NavLink>
                    <NavLink
                      to="/perfil"
                      className={linkClass}
                      onClick={onClose}
                    >
                      <span
                        aria-hidden="true"
                        className="bi bi-person-fill shrink-0"
                      />
                      Perfil
                    </NavLink>
                  </div>

                  {SUBDOMAIN_GROUPS.map((group) => {
                    const visibleLinks = group.links.filter((item) =>
                      can(item.permiso),
                    );
                    if (visibleLinks.length === 0) return null;

                    return (
                      <div
                        key={group.label}
                        className="space-y-1 border-t border-outline-variant pt-2"
                      >
                        <p className="flex items-center gap-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-on-surface">
                          <span
                            aria-hidden="true"
                            className={`bi ${group.icon} shrink-0 text-primary`}
                          />
                          {group.label}
                        </p>

                        {visibleLinks.map((item) => (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            className={linkClass}
                            onClick={onClose}
                          >
                            {item.label}
                          </NavLink>
                        ))}
                      </div>
                    );
                  })}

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
                  <NavLink to="/login" className={linkClass} onClick={onClose}>
                    <span
                      aria-hidden="true"
                      className="bi bi-box-arrow-in-right shrink-0"
                    />
                    Ingresar
                  </NavLink>
                </div>
              )}
            </>
          )}
        </nav>
      </aside>
    </>
  );
}
