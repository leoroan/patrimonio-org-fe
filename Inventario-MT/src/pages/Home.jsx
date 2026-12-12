// Página inicial: muestra bienvenida y atajos frecuentes si hay sesión, o acceso al sistema si es visitante.
import { Link, Navigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { useUiMode } from "@/features/ui-mode";
import SectionCard from "@/components/base/SectionCard";

const ATAJOS = Object.freeze([
  {
    to: "/inventario/bienes",
    titulo: "Bienes patrimoniales",
    descripcion: "Consultá y registrá el inventario de bienes.",
    icono: "bi-box-seam",
    permiso: permiso(ACCIONES.VER, RECURSOS.BIEN),
  },
  {
    to: "/trazabilidad/remitos",
    titulo: "Remitos",
    descripcion: "Emití y seguí comprobantes de entrega o traslado.",
    icono: "bi-file-earmark-text",
    permiso: permiso(ACCIONES.VER, RECURSOS.REMITO),
  },
  {
    to: "/organizacion/empleados",
    titulo: "Empleados",
    descripcion: "Gestioná el personal y sus asignaciones.",
    icono: "bi-people",
    permiso: permiso(ACCIONES.VER, RECURSOS.EMPLEADO),
  },
  {
    to: "/infraestructura/edificios",
    titulo: "Edificios y oficinas",
    descripcion: "Administrá sedes, oficinas y depósitos.",
    icono: "bi-building",
    permiso: permiso(ACCIONES.VER, RECURSOS.EDIFICIO),
  },
  {
    to: "/trazabilidad/movimientos",
    titulo: "Movimientos",
    descripcion: "Revisá el historial de movimientos de cada bien.",
    icono: "bi-arrow-left-right",
    permiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
  },
  {
    to: "/insumos/stock",
    titulo: "Stock de insumos",
    descripcion: "Consultá existencias y alertas de stock bajo mínimo.",
    icono: "bi-droplet-half",
    permiso: permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO),
  },
  {
    to: "/insumos/remitos",
    titulo: "Remitos de insumos",
    descripcion: "Emití y seguí entregas de consumibles por separado.",
    icono: "bi-receipt",
    permiso: permiso(ACCIONES.VER, RECURSOS.REMITO_INSUMO),
  },
  {
    to: "/compras/ordenes-compra",
    titulo: "Órdenes de compra",
    descripcion: "Gestioná proveedores y adquisiciones del organismo.",
    icono: "bi-cart-check",
    permiso: permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA),
  },
  {
    to: "/perfil",
    titulo: "Tu perfil",
    descripcion: "Consultá tus datos de cuenta y permisos.",
    icono: "bi-person-circle",
    permiso: null,
  },
]);

export function Component() {
  const { isAuthenticated, user, can } = useAuth();
  const { isEasyMode } = useUiMode();

  if (isAuthenticated && isEasyMode) {
    return <Navigate to="/facil" replace />;
  }

  const nombre = user?.empleado?.nombre ?? user?.nombre ?? user?.username;
  const atajosVisibles = ATAJOS.filter(
    (item) => !item.permiso || can(item.permiso),
  );

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded border border-outline bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Sistema de gestión patrimonial
        </p>
        <h1 className="text-3xl font-semibold text-on-surface">
          {isAuthenticated && nombre
            ? `Hola, ${nombre}`
            : "Bienvenido a Inventario MT"}
        </h1>
        <p className="max-w-2xl text-sm text-on-surface-variant">
          {isAuthenticated
            ? "Desde acá podés acceder rápido a las tareas más habituales o abrir el panel completo con todos sus subdominios."
            : "Centralizá el registro de bienes patrimoniales, catálogo de marcas y modelos, compras, insumos consumibles con control de stock, ubicaciones físicas y remitos."}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isAuthenticated ? (
            <>
              <Link
                to="/panel"
                className="inline-flex h-10 items-center justify-center rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Ir al panel principal
              </Link>
              <Link
                to="/perfil"
                className="inline-flex h-10 items-center justify-center rounded border border-outline bg-surface px-4 text-xs font-semibold text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Ver mi perfil
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Ingresar al sistema
              </Link>
              <Link
                to="/about"
                className="inline-flex h-10 items-center justify-center rounded border border-outline bg-surface px-4 text-xs font-semibold text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Conocer más
              </Link>
            </>
          )}
        </div>
      </section>

      {isAuthenticated && (
        <SectionCard
          title="Atajos frecuentes"
          subtitle="Accesos directos a las secciones más utilizadas."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {atajosVisibles.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-start gap-3 rounded border border-outline-variant bg-surface-container-low p-3.5 transition-colors hover:border-outline hover:bg-surface-container"
              >
                <span
                  aria-hidden="true"
                  className={`bi ${item.icono} mt-0.5 text-base text-primary`}
                />
                <div>
                  <p className="text-sm font-semibold text-on-surface group-hover:text-primary">
                    {item.titulo}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {item.descripcion}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
