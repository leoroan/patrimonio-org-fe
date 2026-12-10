// Modal reutilizable para consultar, aclarar e imprimir/descargar en PDF cualquier comprobante o acta patrimonial.
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ComprobanteResumenPanel from "@/features/comprobantes/components/ComprobanteResumenPanel";
import { resolverComprobanteParaImpresion } from "@/features/comprobantes/services/operacionPatrimonialService";

function ModalComprobantePdfBody({
  onClose,
  remitoId = null,
  remito = null,
  remitoDetalles = null,
  asignacion = null,
  asignacionId = null,
  movimiento = null,
  bien = null,
  bienes = [],
  tipoOperacion = "",
  catalogos = {},
  advertenciaRemito = "",
  tituloModal = "Comprobante patrimonial PDF",
}) {
  const { user } = useAuth();

  const resolvedRemitoKey = String(
    remitoId ?? getEntityId(remito) ?? movimiento?.remitoId ?? "",
  );
  const resolvedAsigKey = String(
    asignacionId ?? getEntityId(asignacion) ?? "",
  );
  const resolvedMovKey = String(getEntityId(movimiento) ?? "");
  const resolvedBienKey = String(
    getEntityId(bien) ?? asignacion?.bienId ?? movimiento?.bienId ?? "",
  );

  const comprobanteQuery = useQuery({
    queryKey: [
      "comprobante-impresion",
      resolvedRemitoKey,
      resolvedAsigKey,
      resolvedMovKey,
      resolvedBienKey,
      tipoOperacion,
    ],
    queryFn: ({ signal }) =>
      resolverComprobanteParaImpresion({
        remito,
        remitoId,
        remitoDetalles,
        asignacion,
        asignacionId,
        movimiento,
        bien,
        bienes,
        tipoOperacion,
        operadorPatrimonio: user,
        catalogos,
        signal,
      }),
    staleTime: 0,
    gcTime: 1000 * 60 * 2,
  });

  const actaData = comprobanteQuery.data?.actaData ?? null;
  const errorMsg = extractErrorMessage(comprobanteQuery.error);

  return (
    <ModalBase
      open
      onClose={onClose}
      title={tituloModal}
      subtitle="Previsualización documental del comprobante en formato institucional A4 para firma de conformidad."
      maxWidthClass="max-w-3xl"
    >
      {comprobanteQuery.isLoading && (
        <div className="py-8">
          <LoadingSpinner label="Preparando datos del comprobante patrimonial..." />
        </div>
      )}

      {!comprobanteQuery.isLoading && errorMsg && (
        <div className="space-y-3">
          <ErrorMessage message={errorMsg} />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => comprobanteQuery.refetch()}
              className="h-9 rounded border border-primary px-3 text-xs font-semibold text-primary hover:bg-primary-container"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded border border-outline bg-surface px-3 text-xs text-on-surface"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {!comprobanteQuery.isLoading && !errorMsg && actaData && (
        <ComprobanteResumenPanel
          key={actaData.codigoReferencia}
          actaData={actaData}
          advertenciaRemito={advertenciaRemito}
          primaryPrintLabel="Abrir / Imprimir PDF"
          onClose={onClose}
        />
      )}
    </ModalBase>
  );
}

export default function ModalComprobantePdf(props) {
  if (!props.open) return null;
  return <ModalComprobantePdfBody {...props} />;
}
