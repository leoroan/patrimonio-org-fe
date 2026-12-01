// Tabla semántica mínima para listados operativos y relaciones padre-hijo.
import { getEntityId } from "@/lib/formatters";

export default function DataTable({
  columns = [],
  rows = [],
  emptyMessage = "No hay registros disponibles.",
  renderActions,
}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return (
      <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-outline bg-surface-container-low text-xs text-on-surface-variant">
            {columns.map((column) => (
              <th key={column.key} className="px-3 py-2 font-semibold">
                {column.label}
              </th>
            ))}
            {renderActions && (
              <th className="px-3 py-2 font-semibold">Acciones</th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const rowKey = getEntityId(row) || `fila-${index}`;
            return (
              <tr
                key={rowKey}
                className="border-b border-outline-variant align-top hover:bg-surface-container-low"
              >
                {columns.map((column) => (
                  <td key={column.key} className="px-3 py-2 tabular-nums">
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
      </table>
    </div>
  );
}

