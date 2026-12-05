// Detalle de una orden de compra: datos generales, estado y trazabilidad básica.
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ordenCompraService } from "@/services/compras/ordenCompraService";
import {
  ESTADO_ORDEN_COMPRA_BADGE_CLASSES,
  ESTADO_ORDEN_COMPRA_LABELS,
} from "@/domain";
import { extractErrorMessage, formatDateValue } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DetailSkeleton from "@/components/base/DetailSkeleton";

function unwrap(res) {
  const payload = res?.payload ?? res;
  return payload?.data && !Array.isArray(payload.data) ? payload.data : payload;
}

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-on-surface-variant">{label}</dt>
      <dd className="mt-0.5 text-sm text-on-surface">{children || "—"}</dd>
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["ordencompra", "detail", id],
    queryFn: ({ signal }) => ordenCompraService.getById(id, { signal }),
    select: unwrap,
  });

  const estado = data?.estado || "VIGENTE";
  const badge =
    ESTADO_ORDEN_COMPRA_BADGE_CLASSES[estado] ||
    "border border-outline bg-surface-container text-on-surface-variant";

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Compras"
        title={data?.numero ? `Orden de compra ${data.numero}` : "Orden de compra"}
        description="Detalle de la orden de compra."
        backTo="/compras/ordenes-compra"
        backLabel="Órdenes de compra"
      />
      <ErrorMessage message={extractErrorMessage(error)} />
      {isLoading && <DetailSkeleton />}
      {data && (
        <SectionCard title="Datos generales">
          <dl className="grid gap-4 md:grid-cols-3">
            <Field label="Número">{data.numero}</Field>
            <Field label="Fecha">
              {data.fecha ? formatDateValue(data.fecha) : null}
            </Field>
            <Field label="Estado">
              <span
                className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${badge}`}
              >
                {ESTADO_ORDEN_COMPRA_LABELS[estado] || estado}
              </span>
            </Field>
            <Field label="Empresa">
              {data.empresa?.nombre ||
                data.empresa?.razonSocial ||
                data.empresaId}
            </Field>
            <Field label="Proveedor">
              {data.proveedor?.razonSocial ||
                data.proveedor?.nombreFantasia ||
                data.proveedorId}
            </Field>
            <Field label="Expediente">{data.expediente}</Field>
            <div className="md:col-span-3">
              <Field label="Descripción">{data.descripcion}</Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Observaciones">{data.observaciones}</Field>
            </div>
          </dl>
        </SectionCard>
      )}
    </div>
  );
}
