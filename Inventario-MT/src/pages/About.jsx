// Página pública informativa: explica qué es el sistema, para qué sirve y su estado de desarrollo.
import { Link } from "react-router";
import SectionCard from "@/components/base/SectionCard";

const BENEFICIOS = Object.freeze([
  {
    icono: "bi-box-seam",
    titulo: "Inventario centralizado",
    detalle:
      "Reúne todos los bienes patrimoniales por categoría, estado y características en un único registro actualizado.",
  },
  {
    icono: "bi-geo-alt",
    titulo: "Ubicación y responsables",
    detalle:
      "Permite saber en qué edificio, oficina o depósito se encuentra cada bien y quién tiene su tenencia o autorización de uso.",
  },
  {
    icono: "bi-file-earmark-check",
    titulo: "Trazabilidad con remitos",
    detalle:
      "Documenta entregas, traslados y devoluciones mediante remitos, conservando el historial completo de movimientos.",
  },
  {
    icono: "bi-cart-check",
    titulo: "Catálogo y compras integradas",
    detalle:
      "Estandariza marcas, modelos y su compatibilidad con insumos, vinculando proveedores y órdenes de compra.",
  },
  {
    icono: "bi-droplet-half",
    titulo: "Circuito de insumos y stock",
    detalle:
      "Separa el circuito de consumibles del patrimonial, con control de existencias, alertas de stock bajo mínimo y remitos propios.",
  },
  {
    icono: "bi-shield-check",
    titulo: "Acceso según rol",
    detalle:
      "Cada usuario ve y opera únicamente sobre las secciones y acciones habilitadas para su rol.",
  },
]);

export const About = () => {
  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded border border-outline bg-surface p-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Inventario MT
          </p>
          <span className="rounded bg-primary-container px-2.5 py-0.5 text-xs font-semibold text-primary">
            En desarrollo
          </span>
        </div>

        <h1 className="text-3xl font-semibold text-on-surface">
          Acerca del sistema
        </h1>
        <p className="max-w-2xl text-sm text-on-surface-variant">
          Inventario MT es la plataforma para administrar el patrimonio y los
          consumibles de la institución de forma ordenada y transparente.
          Organiza 36 recursos activos en 8 subdominios, separando el circuito
          patrimonial del circuito de insumos con trazabilidad completa.
        </p>

        <div className="rounded border border-outline-variant bg-surface-container-low p-3.5 text-xs text-on-surface-variant">
          <strong className="text-on-surface">Estado del proyecto:</strong> esta
          aplicación cuenta con 8 subdominios operativos (Organización,
          Infraestructura, Catálogo, Compras, Inventario, Insumos, Trazabilidad
          y Acceso) y se encuentra en evolución continua.
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/"
            className="inline-flex h-10 items-center justify-center rounded border border-transparent bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Volver al inicio
          </Link>
          <Link
            to="/panel"
            className="inline-flex h-10 items-center justify-center rounded border border-outline bg-surface px-4 text-xs font-semibold text-on-surface hover:bg-surface-container focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Ir al panel principal
          </Link>
        </div>
      </section>

      <SectionCard
        title="¿Para qué sirve y por qué se usa?"
        subtitle="Principales objetivos del sistema en la gestión diaria."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {BENEFICIOS.map((item) => (
            <div
              key={item.titulo}
              className="flex items-start gap-3 rounded border border-outline-variant bg-surface-container-low p-3.5"
            >
              <span
                aria-hidden="true"
                className={`bi ${item.icono} mt-0.5 text-base text-primary`}
              />
              <div>
                <h2 className="text-sm font-semibold text-on-surface">
                  {item.titulo}
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {item.detalle}
                </p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

// React Router carga este componente de forma diferida al visitar /about.
export const Component = About;
