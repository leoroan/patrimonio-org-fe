// Tabla semántica basada en @tanstack/react-table para listados operativos y relaciones padre-hijo.
import { useEffect, useMemo, useRef, useState } from "react";
import { flexRender } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
} from "@tanstack/react-table/legacy";
import { getEntityId } from "@/lib/formatters";

const EMPTY_ROWS = [];

export default function DataTable({
  columns = [],
  rows = [],
  emptyMessage = "No hay registros disponibles.",
  renderActions,
  actionsWidthClass = "w-44",
  loading = false,
  skeletonRows = 5,
  enableSorting = false,
  manualSorting = false,
  sorting: controlledSorting,
  onSortingChange,
  enableColumnVisibility = false,
  columnVisibility: controlledColumnVisibility,
  onColumnVisibilityChange,
  enableRowSelection = false,
  rowSelection: controlledRowSelection,
  onRowSelectionChange,
}) {
  "use no memo";

  const [internalSorting, setInternalSorting] = useState([]);
  const [internalColumnVisibility, setInternalColumnVisibility] = useState({});
  const [internalRowSelection, setInternalRowSelection] = useState({});
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const columnsMenuRef = useRef(null);

  const sorting =
    controlledSorting !== undefined ? controlledSorting : internalSorting;
  const columnVisibility =
    controlledColumnVisibility !== undefined
      ? controlledColumnVisibility
      : internalColumnVisibility;
  const rowSelection =
    controlledRowSelection !== undefined
      ? controlledRowSelection
      : internalRowSelection;

  const handleSortingChange = onSortingChange ?? setInternalSorting;
  const handleColumnVisibilityChange =
    onColumnVisibilityChange ?? setInternalColumnVisibility;
  const handleRowSelectionChange =
    onRowSelectionChange ?? setInternalRowSelection;

  useEffect(() => {
    if (!columnsMenuOpen) return undefined;

    function handlePointerDown(event) {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(event.target)
      ) {
        setColumnsMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setColumnsMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [columnsMenuOpen]);

  const data = useMemo(
    () => (Array.isArray(rows) ? rows : EMPTY_ROWS),
    [rows],
  );

  const tableColumns = useMemo(() => {
    const defs = [];

    if (enableRowSelection) {
      defs.push({
        id: "__select__",
        enableSorting: false,
        enableHiding: false,
        meta: {
          widthClass: "w-10",
          isSelection: true,
        },
        header: ({ table }) => {
          const isAllSelected = table.getIsAllRowsSelected();
          const isSomeSelected = table.getIsSomeRowsSelected();
          return (
            <input
              type="checkbox"
              className="h-4 w-4 cursor-pointer rounded border-outline accent-primary"
              checked={isAllSelected}
              ref={(el) => {
                if (el) {
                  el.indeterminate = isSomeSelected && !isAllSelected;
                }
              }}
              onChange={table.getToggleAllRowsSelectedHandler()}
              aria-label="Seleccionar todas las filas"
            />
          );
        },
        cell: ({ row }) => (
          <input
            type="checkbox"
            className="h-4 w-4 cursor-pointer rounded border-outline accent-primary"
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onChange={row.getToggleSelectedHandler()}
            aria-label="Seleccionar fila"
          />
        ),
      });
    }

    for (const column of columns) {
      const columnLabel = column.label ?? column.header;
      defs.push({
        id: column.key,
        accessorFn: (row) => row?.[column.key],
        header: () => columnLabel,
        enableSorting:
          column.sortable !== undefined
            ? Boolean(column.sortable)
            : Boolean(enableSorting),
        enableHiding:
          column.enableHiding !== undefined
            ? Boolean(column.enableHiding)
            : true,
        meta: {
          widthClass: column.widthClass || "",
          cellClassName: column.cellClassName || "",
          label: columnLabel ?? column.key,
        },
        cell: ({ row }) =>
          column.render
            ? column.render(row.original)
            : String(row.original?.[column.key] ?? "—"),
      });
    }

    if (renderActions) {
      defs.push({
        id: "__actions__",
        enableSorting: false,
        enableHiding: false,
        meta: {
          widthClass: actionsWidthClass,
          isActions: true,
        },
        header: () => "Acciones",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            {renderActions(row.original)}
          </div>
        ),
      });
    }

    return defs;
  }, [
    columns,
    enableRowSelection,
    enableSorting,
    renderActions,
    actionsWidthClass,
  ]);

  const table = useLegacyTable({
    data,
    columns: tableColumns,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
    },
    getRowId: (row, index) => String(getEntityId(row) ?? `fila-${index}`),
    enableRowSelection,
    manualSorting,
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    onRowSelectionChange: handleRowSelectionChange,
    getCoreRowModel: getCoreRowModel(),
    ...(manualSorting ? {} : { getSortedRowModel: getSortedRowModel() }),
  });

  const hasRows = data.length > 0;
  const showSkeleton = loading && !hasRows;

  if (!loading && !hasRows) {
    return (
      <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
        {emptyMessage}
      </p>
    );
  }

  const hideableColumns = enableColumnVisibility
    ? table.getAllLeafColumns().filter((col) => col.getCanHide())
    : [];
  const visibleLeafColumns = table.getVisibleLeafColumns();

  return (
    <div className="space-y-2">
      {enableColumnVisibility && hideableColumns.length > 0 && (
        <div className="flex justify-end" ref={columnsMenuRef}>
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnsMenuOpen((prev) => !prev)}
              aria-expanded={columnsMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high"
            >
              <span>Columnas</span>
              <span aria-hidden="true">{columnsMenuOpen ? "▲" : "▼"}</span>
            </button>
            {columnsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-20 mt-1 min-w-44 rounded border border-outline bg-surface-container-low p-2 shadow-md"
              >
                <div className="space-y-1">
                  {hideableColumns.map((column) => (
                    <label
                      key={column.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-on-surface-variant hover:bg-surface-container-high"
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 cursor-pointer rounded border-outline accent-primary"
                        checked={column.getIsVisible()}
                        onChange={column.getToggleVisibilityHandler()}
                      />
                      <span className="truncate">
                        {column.columnDef.meta?.label ?? column.id}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div
        className="overflow-x-auto"
        role={showSkeleton ? "status" : undefined}
        aria-label={showSkeleton ? "Cargando registros..." : undefined}
        aria-busy={loading || undefined}
      >
        <table className="w-full min-w-[600px] table-fixed border-collapse text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-outline bg-surface-container-low text-xs text-on-surface-variant"
              >
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta || {};
                  const canSort = header.column.getCanSort();
                  const sortState = header.column.getIsSorted();
                  const ariaSort = canSort
                    ? sortState === "asc"
                      ? "ascending"
                      : sortState === "desc"
                        ? "descending"
                        : "none"
                    : undefined;

                  return (
                    <th
                      key={header.id}
                      aria-sort={ariaSort}
                      className={`px-3 py-2 font-semibold ${
                        meta.isActions ? "whitespace-nowrap " : ""
                      }${meta.widthClass || ""}`}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 font-semibold text-on-surface-variant hover:text-on-surface focus:outline-none focus-visible:underline"
                        >
                          <span>
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                          </span>
                          <span
                            aria-hidden="true"
                            className="text-[10px] leading-none"
                          >
                            {sortState === "asc"
                              ? "▲"
                              : sortState === "desc"
                                ? "▼"
                                : "⇅"}
                          </span>
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          {showSkeleton ? (
            <tbody className="animate-pulse">
              {Array.from({ length: skeletonRows }).map((_, rowIndex) => (
                <tr
                  key={`skeleton-${rowIndex}`}
                  className="border-b border-outline-variant align-top"
                >
                  {visibleLeafColumns.map((column, colIndex) => {
                    const meta = column.columnDef.meta || {};
                    if (meta.isSelection) {
                      return (
                        <td key={column.id} className="px-3 py-2.5">
                          <div className="h-4 w-4 rounded bg-surface-container-high" />
                        </td>
                      );
                    }
                    if (meta.isActions) {
                      return (
                        <td key={column.id} className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <div className="h-6 w-14 rounded bg-surface-container-highest" />
                            <div className="h-6 w-14 rounded bg-surface-container-high" />
                          </div>
                        </td>
                      );
                    }
                    return (
                      <td key={column.id} className="px-3 py-2.5">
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
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ) : (
            <tbody
              className={loading ? "opacity-60 transition-opacity" : undefined}
            >
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-outline-variant align-top hover:bg-surface-container-low"
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta || {};
                    const isSpecial = meta.isActions || meta.isSelection;
                    return (
                      <td
                        key={cell.id}
                        className={
                          isSpecial
                            ? "px-3 py-2"
                            : `px-3 py-2 tabular-nums break-words ${meta.cellClassName || ""}`
                        }
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
    </div>
  );
}
