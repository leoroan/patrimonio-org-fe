// Panel central de navegación y mapa de fronteras funcionales de los 5 subdominios y 26 modelos.
import { Link } from "react-router";
import { SUBDOMINIOS } from "@/domain";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";

const SUBDOMAIN_LINKS = Object.freeze({
  organizacion: [
    { to: "/organizacion/empresas", label: "Empresas y estructura raíz" },
    { to: "/organizacion/direcciones", label: "Direcciones y jerarquía" },
    { to: "/organizacion/empleados", label: "Empleados, adscripciones y responsabilidades" },
  ],
  infraestructura: [
    { to: "/infraestructura/edificios", label: "Edificios, oficinas y depósitos" },
    { to: "/infraestructura/ubicaciones", label: "Ubicaciones físicas tipificadas" },
  ],
  inventario: [
    { to: "/inventario/categorias", label: "Categorías y subcategorías de bien" },
    { to: "/inventario/bienes", label: "Bienes patrimoniales (ficha integral)" },
    { to: "/inventario/operaciones", label: "Operaciones vigentes de inventario" },
  ],
  trazabilidad: [
    { to: "/trazabilidad/remitos", label: "Remitos y renglones de detalle" },
    { to: "/trazabilidad/movimientos", label: "Movimientos históricos de bienes" },
  ],
  acceso: [
    { to: "/acceso/usuarios", label: "Usuarios, sesiones y roles asignados" },
    { to: "/acceso/roles", label: "Roles, permisos y matriz de acceso" },
    { to: "/acceso/auditoria", label: "Auditoría técnica inmutable" },
  ],
});

const FRONTERAS_DOMINIO = Object.freeze([
  {
    titulo: "Adscripción de Empleado frente a Responsabilidad de Oficina",
    detalle:
      "La adscripción indica dónde presta funciones el empleado (admite como máximo una vigente); la responsabilidad designa formalmente quién responde por una oficina.",
  },
  {
    titulo: "Ubicación física frente a Oficina y Depósito",
    detalle:
      "Ubicación es la base espacial tipificada (EDIFICIO, OFICINA o DEPOSITO). Oficina y Depósito especializan esa ubicación; un depósito resguarda stock pero no recibe asignaciones.",
  },
  {
    titulo: "Asignación frente a Autorización de Uso",
    detalle:
      "La asignación define la tenencia formal con destinatario exclusivo (empleado, oficina o dirección). La autorización habilita el uso operativo por empleados sin transferir tenencia.",
  },
  {
    titulo: "Remito frente a Movimiento de Bien y Auditoría",
    detalle:
      "El remito es el comprobante documental (PENDIENTE, CONFIRMADO, ANULADO); el movimiento es el evento patrimonial inmutable sobre el bien; la auditoría registra cambios técnicos de entidades.",
  },
]);

export function Component() {
  const subdominiosLista = Object.values(SUBDOMINIOS);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Arquitectura funcional"
        title="Panel de subdominios patrimoniales"
        description="Acceso estructurado a los 5 subdominios y 26 recursos del sistema, manteniendo las fronteras relacionales del modelo de datos."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {subdominiosLista.map((sub) => {
          const enlaces = SUBDOMAIN_LINKS[sub.clave] ?? [];
          return (
            <SectionCard
              key={sub.clave}
              title={`${sub.etiqueta} (${sub.recursos.length} modelos)`}
              subtitle={`Subdominio: ${sub.clave}`}
            >
              <ul className="space-y-1 text-xs text-on-surface-variant">
                {sub.recursos.map((recurso) => (
                  <li key={recurso.clave}>
                    <strong className="text-on-surface">{recurso.nombre}</strong>{" "}
                    <span>({recurso.ruta})</span>
                    {recurso.paranoid ? " · borrado lógico" : ""}
                    {recurso.inmutable ? " · inmutable" : ""}
                  </li>
                ))}
              </ul>
              <nav
                aria-label={`Vistas de ${sub.etiqueta}`}
                className="flex flex-wrap gap-2 border-t border-outline-variant pt-3"
              >
                {enlaces.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="rounded border border-outline bg-surface-container-low px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary-container"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SectionCard>
          );
        })}
      </div>

      <SectionCard
        title="Fronteras semánticas del dominio"
        subtitle="Reglas estructurales representadas en las vistas relacionales"
      >
        <dl className="grid gap-3 md:grid-cols-2">
          {FRONTERAS_DOMINIO.map((item) => (
            <div
              key={item.titulo}
              className="rounded border border-outline-variant bg-surface-container-low p-3"
            >
              <dt className="text-xs font-semibold text-on-surface">
                {item.titulo}
              </dt>
              <dd className="mt-1 text-xs text-on-surface-variant">
                {item.detalle}
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </div>
  );
}

