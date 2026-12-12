// Panel institucional reutilizable de resumen de comprobante, aclaraciones de impresión y emisión PDF.
import { useState } from "react";
import { TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES } from "@/domain/patrimonioConstants";
import { extractErrorMessage } from "@/lib/formatters";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import ErrorMessage from "@/components/ErrorMessage";
import { showSuccess } from "@/utils/alerts";
import { createActaPatrimonialDocDefinition } from "@/features/comprobantes/pdf/actaPatrimonialTemplate";
import {
  downloadActaPdf,
  openActaPdf,
} from "@/features/comprobantes/pdf/pdfClient";

function getEstadoBadgeClasses(estadoDocumento) {
  switch (estadoDocumento) {
    case "CONFIRMADO":
      return "border border-success/30 bg-success-container text-on-success-container";
    case "PENDIENTE":
      return "border border-warning/30 bg-warning-container text-on-warning-container";
    case "ANULADO":
      return "border border-error/30 bg-error-container text-on-error-container";
    case "CONSTANCIA":
      return "border border-primary/30 bg-primary-container text-primary";
    default:
      return "border border-outline bg-surface-container text-on-surface-variant";
  }
}

export default function ComprobanteResumenPanel({
  actaData,
  mensajeExito = "",
  advertenciaRemito = "",
  primaryPrintLabel = "Abrir / Imprimir PDF",
  onClose,
}) {
  const [aclaracionAdicional, setAclaracionAdicional] = useState(
    () => actaData?.aclaracionAdicional ?? "",
  );
  const [renglonesManualOverride, setRenglonesManualOverride] = useState(null);
  const [pdfAction, setPdfAction] = useState(null);
  const [pdfError, setPdfError] = useState("");

  const incluirRenglones =
    renglonesManualOverride !== null
      ? renglonesManualOverride
      : Boolean(actaData?.incluirRenglonesManuscritos);

  function buildCurrentDocDefinition() {
    return createActaPatrimonialDocDefinition({
      ...actaData,
      aclaracionAdicional: aclaracionAdicional.trim(),
      incluirRenglonesManuscritos: incluirRenglones,
    });
  }

  async function handleAbrirPdf() {
    if (!actaData) return;
    setPdfError("");
    setPdfAction("open");
    try {
      const docDefinition = buildCurrentDocDefinition();
      const result = await openActaPdf(docDefinition, {
        filename: actaData.nombreArchivoSugerido,
      });
      if (result?.fallbackDownload) {
        showSuccess(
          "Ventana emergente bloqueada: el comprobante PDF se descargó automáticamente",
        );
      }
    } catch (err) {
      setPdfError(
        extractErrorMessage(err) ||
          "No se pudo generar el documento PDF para previsualización.",
      );
    } finally {
      setPdfAction(null);
    }
  }

  async function handleDescargarPdf() {
    if (!actaData) return;
    setPdfError("");
    setPdfAction("download");
    try {
      const docDefinition = buildCurrentDocDefinition();
      await downloadActaPdf(docDefinition, actaData.nombreArchivoSugerido);
    } catch (err) {
      setPdfError(
        extractErrorMessage(err) || "No se pudo descargar el archivo PDF.",
      );
    } finally {
      setPdfAction(null);
    }
  }

  if (!actaData) return null;

  const opBadgeClass =
    TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES[actaData.tipoOperacion] ||
    "border border-outline bg-surface-container text-on-surface-variant";
  const estadoBadgeClass = getEstadoBadgeClasses(actaData.estadoDocumento);

  const estadoTexto =
    actaData.estadoDocumento === "CONSTANCIA"
      ? "Acta de constancia"
      : actaData.estadoDocumento;

  return (
    <div className="space-y-4">
      {mensajeExito && (
        <div className="flex items-start gap-2.5 rounded border border-success/30 bg-success-container px-3.5 py-2.5 text-xs text-on-success-container">
          <i
            className="bi bi-check-circle-fill mt-0.5 shrink-0 text-sm"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold">{mensajeExito}</p>
            <p>
              El comprobante se encuentra listo para imprimirse en hoja A4 y
              recabar las firmas correspondientes.
            </p>
          </div>
        </div>
      )}

      {advertenciaRemito && (
        <div className="flex items-start gap-2.5 rounded border border-warning/40 bg-warning-container px-3.5 py-2.5 text-xs text-on-warning-container">
          <i
            className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0 text-sm"
            aria-hidden="true"
          />
          <p>{advertenciaRemito}</p>
        </div>
      )}

      {!advertenciaRemito && actaData.esActaConstancia && (
        <div className="flex items-start gap-2.5 rounded border border-primary/30 bg-primary-container px-3.5 py-2 text-xs text-on-primary-container">
          <i
            className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
            aria-hidden="true"
          />
          <p>
            <strong>Acta de constancia patrimonial:</strong> comprobante
            reconstruido a partir del registro operativo de custodia o
            movimiento (sin remito formal vinculado).
          </p>
        </div>
      )}

      {actaData.esAnulado && (
        <div className="rounded border border-error/40 bg-error-container px-3.5 py-2 text-xs font-medium text-on-error-container">
          Este remito se encuentra ANULADO. El PDF incluirá marca de agua e
          indicación explícita de invalidez operativa.
          {actaData.motivoAnulacion
            ? ` Motivo: ${actaData.motivoAnulacion}.`
            : ""}
        </div>
      )}

      <ErrorMessage message={pdfError} />

      {/* Resumen de cabecera y partes */}
      <div className="rounded border border-outline bg-surface-container-low p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2.5">
          <div className="space-y-0.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-on-surface-variant">
              {actaData.tipoDocumentoLabel}
            </p>
            <p className="text-sm font-semibold tabular-nums text-primary">
              {actaData.codigoReferencia}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${opBadgeClass}`}
            >
              {actaData.tipoOperacionLabel}
            </span>
            <span
              className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${estadoBadgeClass}`}
            >
              {estadoTexto}
            </span>
            {actaData.esSnapshotInmutable && (
              <span
                title={
                  actaData.confirmadoEn
                    ? `Documento histórico inmutable (${actaData.confirmadoEn})`
                    : "Documento histórico inmutable"
                }
                className="inline-flex items-center gap-1 rounded border border-outline bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant"
              >
                <i className="bi bi-lock-fill text-[10px]" aria-hidden="true" />
                <span>Registro inmutable</span>
              </span>
            )}
            <span className="rounded border border-outline bg-surface px-2 py-0.5 text-[11px] font-medium tabular-nums text-on-surface">
              Fecha: {actaData.fechaDocumento}
            </span>
          </div>
        </div>

        <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
          <div className="space-y-1 rounded border border-outline-variant bg-surface p-2.5">
            <p className="text-[11px] font-semibold text-primary">
              {actaData.entrega.tituloSeccion}
            </p>
            <p className="font-medium text-on-surface">
              {actaData.entrega.titular}
            </p>
            {actaData.entrega.unidadOrganizativa &&
              actaData.entrega.unidadOrganizativa !== "—" &&
              actaData.entrega.unidadOrganizativa !==
                actaData.entrega.titular && (
                <p className="text-on-surface-variant">
                  Unidad: {actaData.entrega.unidadOrganizativa}
                </p>
              )}
            <p className="text-on-surface-variant">
              Firmante:{" "}
              <span className="font-medium text-on-surface">
                {actaData.entrega.responsableNombre !== "—"
                  ? actaData.entrega.responsableNombre
                  : "Para completar en papel"}
              </span>
              {actaData.entrega.responsableDocumento &&
              actaData.entrega.responsableDocumento !== "—"
                ? ` (${actaData.entrega.responsableDocumento})`
                : ""}
            </p>
            <p className="text-on-surface-variant">
              Ubicación: {actaData.entrega.ubicacion}
            </p>
          </div>

          <div className="space-y-1 rounded border border-outline-variant bg-surface p-2.5">
            <p className="text-[11px] font-semibold text-primary">
              {actaData.recepcion.tituloSeccion}
            </p>
            <p className="font-medium text-on-surface">
              {actaData.recepcion.titular}
            </p>
            {actaData.recepcion.unidadOrganizativa &&
              actaData.recepcion.unidadOrganizativa !== "—" &&
              actaData.recepcion.unidadOrganizativa !==
                actaData.recepcion.titular && (
                <p className="text-on-surface-variant">
                  Unidad: {actaData.recepcion.unidadOrganizativa}
                </p>
              )}
            <p className="text-on-surface-variant">
              Responsable firmante:{" "}
              <span className="font-medium text-on-surface">
                {actaData.recepcion.responsableNombre !== "—"
                  ? actaData.recepcion.responsableNombre
                  : "Para completar en papel"}
              </span>
              {actaData.recepcion.responsableCargo &&
              actaData.recepcion.responsableCargo !== "—"
                ? ` · ${actaData.recepcion.responsableCargo}`
                : ""}
            </p>
            <p className="text-on-surface-variant">
              Ubicación: {actaData.recepcion.ubicacion}
            </p>
          </div>
        </div>
      </div>

      {/* Bienes incluidos */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-on-surface">
            Bienes incluidos ({actaData.totalBienes})
          </h3>
        </div>
        <div className="max-h-44 overflow-y-auto rounded border border-outline">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-surface-container-low text-[11px] font-semibold text-on-surface-variant">
              <tr className="border-b border-outline-variant">
                <th className="px-2.5 py-1.5">Nº Patrimonio</th>
                <th className="px-2.5 py-1.5">MT / Equipo</th>
                <th className="px-2.5 py-1.5">Bien / Descripción</th>
                <th className="px-2.5 py-1.5">Nº Serie</th>
                <th className="px-2.5 py-1.5">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant bg-surface">
              {actaData.bienes.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-3 text-center text-on-surface-variant"
                  >
                    Sin bienes detallados en el comprobante.
                  </td>
                </tr>
              ) : (
                actaData.bienes.map((b, idx) => (
                  <tr key={b.bienId ?? idx}>
                    <td className="px-2.5 py-1.5 font-semibold tabular-nums text-on-surface">
                      {b.numeroPatrimonio}
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums text-on-surface">
                      {b.mtEquipo}
                    </td>
                    <td className="px-2.5 py-1.5 text-on-surface">
                      <div>{b.descripcion}</div>
                      {b.marcaModelo && (
                        <div className="text-[11px] text-on-surface-variant">
                          {b.marcaModelo}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums text-on-surface-variant">
                      {b.numeroSerie}
                    </td>
                    <td className="px-2.5 py-1.5 text-on-surface">
                      {b.estado}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Observaciones persistidas y aclaración opcional de impresión */}
      <div className="space-y-3 rounded border border-outline-variant bg-surface-container-low p-3 text-xs">
        <div>
          <span className="font-semibold text-on-surface-variant">
            Observaciones registradas:
          </span>{" "}
          <span className="text-on-surface">
            {actaData.observaciones || "Sin observaciones registradas."}
          </span>
        </div>

        <label className="block space-y-1">
          <span className="font-semibold text-on-surface">
            Aclaración o nota adicional para impresión (opcional)
          </span>
          <textarea
            rows={2}
            value={aclaracionAdicional}
            onChange={(e) => setAclaracionAdicional(e.target.value)}
            placeholder="Ej.: Se entrega con fuente de alimentación, cable HDMI y maletín; pendiente firma de conformidad final..."
            className="w-full rounded border border-outline bg-surface px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/75 focus-ring"
          />
          <span className="block text-[11px] text-on-surface-variant">
            Este texto se incorpora únicamente en el PDF emitido ahora, sin
            modificar los registros históricos de la base de datos.
          </span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-on-surface">
          <input
            type="checkbox"
            checked={incluirRenglones}
            onChange={(e) => setRenglonesManualOverride(e.target.checked)}
            className="h-4 w-4 rounded border-outline accent-primary"
          />
          <span>
            Incluir renglones para observaciones manuscritas en papel
          </span>
        </label>
      </div>

      {/* Botonera de emisión PDF */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onClose && (
          <button
            type="button"
            disabled={Boolean(pdfAction)}
            onClick={onClose}
            className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Cerrar
          </button>
        )}
        <button
          type="button"
          disabled={Boolean(pdfAction)}
          onClick={handleDescargarPdf}
          className="inline-flex h-9 items-center gap-1.5 rounded border border-primary bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-primary-container disabled:opacity-50"
        >
          {pdfAction === "download" ? (
            <ButtonSpinner />
          ) : (
            <i className="bi bi-download" aria-hidden="true" />
          )}
          <span>
            {pdfAction === "download" ? "Generando..." : "Descargar PDF"}
          </span>
        </button>
        <button
          type="button"
          disabled={Boolean(pdfAction)}
          onClick={handleAbrirPdf}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
        >
          {pdfAction === "open" ? (
            <ButtonSpinner />
          ) : (
            <i className="bi bi-printer" aria-hidden="true" />
          )}
          <span>
            {pdfAction === "open" ? "Abriendo PDF..." : primaryPrintLabel}
          </span>
        </button>
      </div>
    </div>
  );
}
