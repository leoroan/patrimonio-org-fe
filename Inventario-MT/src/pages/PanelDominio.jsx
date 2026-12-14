// Panel principal: accesos directos a las áreas de gestión en lenguaje claro y según permisos.
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";

const AREAS = Object.freeze([
  {
    clave: "organizacion",
    titulo: "Organización",
    descripcion:
      "Administrá empresas, direcciones y el personal de la institución.",
    icono: "bi-diagram-3",
    enlaces: [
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
    clave: "infraestructura",
    titulo: "Infraestructura",
    descripcion:
      "Gestioná edificios, oficinas, depósitos y ubicaciones físicas.",
    icono: "bi-building",
    enlaces: [
      {
        to: "/infraestructura/edificios",
        label: "Edificios",
        permiso: permiso(ACCIONES.VER, RECURSOS.EDIFICIO),
      },
      {
        to: "/infraestructura/ubicaciones",
        label: "Ubicaciones",
        permiso: permiso(ACCIONES.VER, RECURSOS.UBICACION),
      },
    ],
  },
  {
    clave: "catalogo",
    titulo: "Catálogo",
    descripcion:
      "Administrá marcas, modelos de equipos y compatibilidad con insumos.",
    icono: "bi-tags",
    enlaces: [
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
    clave: "compras",
    titulo: "Compras",
    descripcion:
      "Gestioná proveedores y órdenes de compra para bienes e insumos.",
    icono: "bi-cart-check",
    enlaces: [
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
    clave: "inventario",
    titulo: "Inventario",
    descripcion:
      "Registrá categorías, bienes patrimoniales y operaciones vigentes.",
    icono: "bi-box-seam",
    enlaces: [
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
    clave: "insumos",
    titulo: "Insumos",
    descripcion:
      "Controlá el catálogo de consumibles, stock con alertas bajo mínimo, remitos y movimientos.",
    icono: "bi-droplet-half",
    enlaces: [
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
    clave: "trazabilidad",
    titulo: "Trazabilidad",
    descripcion:
      "Emití remitos patrimoniales y consultá el historial de movimientos de cada bien.",
    icono: "bi-arrow-left-right",
    enlaces: [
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
    clave: "acceso",
    titulo: "Acceso y auditoría",
    descripcion:
      "Administrá usuarios, roles de acceso y el registro de actividad.",
    icono: "bi-shield-lock",
    enlaces: [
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

const PASOS_USO = Object.freeze([
  {
    titulo: "1. Estructura, catálogo y compras",
    detalle:
      "Cargá empresas, direcciones, ubicaciones, marcas, modelos compatibles, proveedores y órdenes de compra.",
  },
  {
    titulo: "2. Bienes patrimoniales e insumos",
    detalle:
      "Registrá bienes patrimoniales por categoría y administrá el catálogo y stock de consumibles en circuitos separados.",
  },
  {
    titulo: "3. Remitos, alertas y seguimiento",
    detalle:
      "Documentá entregas con remitos patrimoniales o de insumos, monitoreá alertas de stock bajo mínimo y consultá movimientos.",
  },
]);

export function Component() {
  const { user, can } = useAuth();
  const nombre = user?.empleado?.nombre ?? user?.nombre ?? user?.username;

  const areasVisibles = AREAS.map((area) => ({
    ...area,
    enlaces: area.enlaces.filter((item) => can(item.permiso)),
  })).filter((area) => area.enlaces.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inicio rápido"
        title={nombre ? `Bienvenido, ${nombre}` : "Panel principal"}
        description="Seleccioná alguno de los 8 subdominios para consultar o gestionar los 36 recursos activos del sistema."
      />

      {areasVisibles.length === 0 ? (
        <SectionCard title="Sin accesos habilitados">
          <p className="text-sm text-on-surface-variant">
            Tu usuario todavía no tiene permisos asignados para acceder a los
            módulos. Consultá con un administrador si necesitás acceso.
          </p>
        </SectionCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {areasVisibles.map((area) => (
            <SectionCard
              key={area.clave}
              title={
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`bi ${area.icono} text-primary`}
                  />
                  {area.titulo}
                </span>
              }
              subtitle={area.descripcion}
            >
              <nav
                aria-label={`Accesos de ${area.titulo}`}
                className="flex flex-wrap gap-2 pt-1"
              >
                {area.enlaces.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="rounded border border-outline bg-surface-container-low px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary-container"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SectionCard>
          ))}
        </div>
      )}

      <SectionCard
        title="¿Cómo funciona el sistema?"
        subtitle="Resumen rápido del flujo de trabajo habitual."
      >
        <div className="grid gap-3 md:grid-cols-3">
          {PASOS_USO.map((paso) => (
            <div
              key={paso.titulo}
              className="rounded border border-outline-variant bg-surface-container-low p-3"
            >
              <h3 className="text-xs font-semibold text-on-surface">
                {paso.titulo}
              </h3>
              <p className="mt-1 text-xs text-on-surface-variant">
                {paso.detalle}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
