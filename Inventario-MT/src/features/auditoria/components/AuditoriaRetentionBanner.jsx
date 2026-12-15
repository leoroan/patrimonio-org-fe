// Banner reutilizable de aviso de retención de auditoría con exportación rápida a PDF (30 / 60 días).
import { useState } from "react";
import { env } from "@/lib/env";
import { extractErrorMessage } from "@/lib/formatters";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import { showError, showSuccess, showWarning } from "@/utils/alerts";
import { exportAuditoriaPdf } from "@/features/auditoria/services/exportAuditoriaPdf";

const EXPORT_WINDOWS = [30, 60];

export default function AuditoriaRetentionBanner({
  usuarioMap = null,
  retentionDays = env.auditRetentionDays,
}) {
  const [exportingDays, setExportingDays] = useState(null);

  async function handleExport(days) {
    if (exportingDays !== null) return;
    setExportingDays(days);

    try {
      const result = await exportAuditoriaPdf({
        days,
        usuarioMap,
        retentionDays,
      });

      if (!result.exported) {
        await showWarning(
          "Sin registros para exportar",
          `No se encontraron eventos de auditoría en los últimos ${days} días.`,
        );
        return;
      }

      const label = result.count === 1 ? "registro" : "registros";
      showSuccess(`PDF de auditoría descargado (${result.count} ${label})`);
    } catch (err) {
      showError(
        "No se pudo exportar la auditoría",
        extractErrorMessage(err),
      );
    } finally {
      setExportingDays(null);
    }
  }

  const isExporting = exportingDays !== null;

  return (
    <section
      aria-label="Política de retención y exportación de auditoría"
      className="rounded border border-warning/30 bg-warning-container p-4 text-on-warning-container"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5">
          <i
            className="bi bi-clock-history mt-0.5 shrink-0 text-base text-warning"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-semibold text-on-warning-container">
              Retención de auditoría: {retentionDays} días
            </p>
            <p>
              Los registros de auditoría se conservan durante{" "}
              <strong>{retentionDays} días</strong> y se depuran automáticamente
              todos los días a las 03:00 hs. Podés descargar un respaldo en PDF
              cuando lo necesites.
            </p>
            <p className="font-medium">
              Solo se elimina el registro de auditoría; los bienes, propiedades,
              asignaciones, movimientos, remitos, ubicaciones y demás datos
              patrimoniales NO se borran.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          {EXPORT_WINDOWS.map((days) => {
            const isCurrent = exportingDays === days;
            return (
              <button
                key={days}
                type="button"
                disabled={isExporting}
                onClick={() => handleExport(days)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container disabled:opacity-50 focus-ring"
              >
                {isCurrent ? (
                  <ButtonSpinner />
                ) : (
                  <i
                    className="bi bi-file-earmark-pdf text-error"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isCurrent ? "Generando PDF..." : `PDF últimos ${days} días`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
