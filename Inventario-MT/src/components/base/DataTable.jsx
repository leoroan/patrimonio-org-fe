// Tabla semántica mínima para listados operativos y relaciones padre-hijo.
import { getEntityId } from "@/lib/formatters";

export default function DataTable({
  columns = [],
  rows = [],
  emptyMessage = "No hay registros disponibles.",
  renderActions,
  actionsWidthClass = "w-44",
  loading = false,
  skeletonRows = 5,
}) {
  const hasRows = Array.isArray(rows) && rows.length > 0;
  const showSkeleton = loading && !hasRows;

  if (!loading && !hasRows) {
    return (
      <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div
      className="overflow-x-auto"
      role={showSkeleton ? "status" : undefined}
      aria-label={showSkeleton ? "Cargando registros..." : undefined}
      aria-busy={loading || undefined}
    >
      <table className="w-full min-w-[600px] table-fixed border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-outline bg-surface-container-low text-xs text-on-surface-variant">
            {columns.map((column) => (
              <th
                key={column.key}
                className={`px-3 py-2 font-semibold ${column.widthClass || ""}`}
              >
                {column.label ?? column.header}
              </th>
            ))}
            {renderActions && (
              <th
                className={`px-3 py-2 font-semibold whitespace-nowrap ${actionsWidthClass}`}
              >
                Acciones
              </th>
            )}
          </tr>
        </thead>
        {showSkeleton ? (
          <tbody className="animate-pulse">
            {Array.from({ length: skeletonRows }).map((_, rowIndex) => (
              <tr
                key={`skeleton-${rowIndex}`}
                className="border-b border-outline-variant align-top"
              >
                {columns.map((column, colIndex) => (
                  <td key={column.key} className="px-3 py-2.5">
                    <div
                      className={`h-4 rounded ${
                        colIndex === 0
                          ? "w-3/4 bg-surface-container-highest"
                          : colIndex % 2 === 0
                            ? "w-5/6 bg-surface-container-high"
                            : "w-2/3 bg-surface-container-high"
                      }`}
                    />
                  </td>
                ))}
                {renderActions && (
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <div className="h-6 w-14 rounded bg-surface-container-highest" />
                      <div className="h-6 w-14 rounded bg-surface-container-high" />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        ) : (
          <tbody
            className={loading ? "opacity-60 transition-opacity" : undefined}
          >
            {rows.map((row, index) => {
              const rowKey = getEntityId(row) || `fila-${index}`;
              return (
                <tr
                  key={rowKey}
                  className="border-b border-outline-variant align-top hover:bg-surface-container-low"
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-3 py-2 tabular-nums break-words ${column.cellClassName || ""}`}
                    >
                      {column.render
                        ? column.render(row)
                        : String(row?.[column.key] ?? "—")}
                    </td>
                  ))}
                  {renderActions && (
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {renderActions(row)}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        )}
      </table>
    </div>
  );
}
