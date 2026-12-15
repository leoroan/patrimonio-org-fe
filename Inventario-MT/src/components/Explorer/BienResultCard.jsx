// Tarjeta compacta de resultado de bien patrimonial con acciones directas de asignación, retiro y vista rápida.
import ButtonSpinner from "@/components/base/ButtonSpinner";
import { formatBienSummary } from "@/components/Explorer/explorerUtils";

export default function BienResultCard({
  bien,
  categoriaLabel = "",
  contextBadge = null,
  custodiaText = "",
  canAssign = false,
  canReturn = false,
  resolvingReturn = false,
  onAssign,
  onReturn,
  onQuickView,
}) {
  const summary = formatBienSummary(bien);
  const resolvedCategoria = categoriaLabel || summary.categoria;
  const showAssignBtn = canAssign && summary.estado === "DISPONIBLE";
  const showReturnBtn = canReturn && summary.estado === "ASIGNADO";

  return (
    <article className="flex flex-col justify-between gap-3 rounded border border-outline-variant bg-surface p-3.5 transition-colors hover:border-outline sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${summary.estadoBadgeClass}`}
          >
            {summary.estadoLabel}
          </span>

          {summary.mt && (
            <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-semibold text-on-surface tabular-nums">
              MT: {summary.mt}
            </span>
          )}

          {summary.patrimonio && (
            <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface tabular-nums">
              Pat.: {summary.patrimonio}
            </span>
          )}

          {summary.serie && (
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              Serie: {summary.serie}
            </span>
          )}

          {resolvedCategoria && (
            <span className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
              <i className="bi bi-tag text-primary" aria-hidden="true" />
              <span>{resolvedCategoria}</span>
            </span>
          )}

          {contextBadge}
        </div>

        <p className="text-sm font-semibold text-on-surface">
          {summary.descripcion}
          {summary.marcaModelo &&
          !summary.descripcion
            .toLowerCase()
            .includes(summary.marcaModelo.toLowerCase())
            ? ` · ${summary.marcaModelo}`
            : ""}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
          {summary.ubicacionNombre && (
            <span className="inline-flex items-center gap-1">
              <i className="bi bi-geo-alt text-primary" aria-hidden="true" />
              <span>
                Ubicación física:{" "}
                <strong className="font-medium text-on-surface">
                  {summary.ubicacionNombre}
                </strong>
                {summary.edificioNombre ? ` (${summary.edificioNombre})` : ""}
              </span>
            </span>
          )}

          {custodiaText && (
            <span className="inline-flex items-center gap-1">
              <i
                className="bi bi-shield-check text-primary"
                aria-hidden="true"
              />
              <span>{custodiaText}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {showAssignBtn && onAssign && (
          <button
            type="button"
            onClick={() => onAssign(bien)}
            className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
          >
            <i className="bi bi-arrow-right-circle" aria-hidden="true" />
            <span>Asignar</span>
          </button>
        )}

        {showReturnBtn && onReturn && (
          <button
            type="button"
            disabled={resolvingReturn}
            onClick={() => onReturn(bien)}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-warning/40 bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container hover:opacity-90 focus-ring disabled:opacity-50"
          >
            {resolvingReturn ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-box-arrow-in-left" aria-hidden="true" />
            )}
            <span>Retirar / Devolver</span>
          </button>
        )}

        {onQuickView && (
          <button
            type="button"
            onClick={() => onQuickView(bien)}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
          >
            <i className="bi bi-eye" aria-hidden="true" />
            <span>Detalle rápido</span>
          </button>
        )}
      </div>
    </article>
  );
}
