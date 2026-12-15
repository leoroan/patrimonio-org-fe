// Barra de herramientas reutilizable para tablas CRUD con búsqueda server-side, ordenamiento y filtros extra.
import { useEffect, useRef, useState } from "react";

export default function TableToolbar({
  crud,
  searchFields = [],
  searchPlaceholder = "Buscar...",
  sortOptions = [],
  defaultOrder = "id",
  defaultDirection = "ASC",
  extraFilters = {},
  hasExtraFilters = false,
  onResetExtraFilters,
  children,
}) {
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState(() => crud?.params?.order || defaultOrder);
  const [direction, setDirection] = useState(
    () => crud?.params?.direction || defaultDirection,
  );

  const lastAppliedSearchRef = useRef("");
  const latestRef = useRef({ crud, extraFilters, order, direction });

  useEffect(() => {
    latestRef.current = { crud, extraFilters, order, direction };
  });

  function buildContainsFields(query) {
    const q = query.trim();
    const fields = {};
    for (const field of searchFields) {
      fields[`${field}__contains`] = q || undefined;
    }
    return fields;
  }

  function buildPayload({
    nextSearch = search,
    nextOrder = order,
    nextDirection = direction,
    nextExtraFilters = extraFilters,
    targetCrud = crud,
  } = {}) {
    return {
      activo: targetCrud?.params?.activo,
      ...nextExtraFilters,
      ...(sortOptions.length > 0
        ? { order: nextOrder, direction: nextDirection }
        : {}),
      ...buildContainsFields(nextSearch),
    };
  }

  useEffect(() => {
    if (search === lastAppliedSearchRef.current) return;
    if (!latestRef.current.crud?.setFilters || searchFields.length === 0) {
      return;
    }

    const timer = setTimeout(() => {
      lastAppliedSearchRef.current = search;
      const {
        crud: currentCrud,
        extraFilters: currentExtraFilters,
        order: currentOrder,
        direction: currentDirection,
      } = latestRef.current;
      currentCrud
        ?.setFilters?.(
          buildPayload({
            nextSearch: search,
            nextOrder: currentOrder,
            nextDirection: currentDirection,
            nextExtraFilters: currentExtraFilters,
            targetCrud: currentCrud,
          }),
        )
        .catch(() => {});
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function handleOrderChange(event) {
    const nextOrder = event.target.value;
    setOrder(nextOrder);
    crud?.setFilters?.(buildPayload({ nextOrder })).catch(() => {});
  }

  function handleDirectionToggle() {
    const nextDirection = direction === "ASC" ? "DESC" : "ASC";
    setDirection(nextDirection);
    crud?.setFilters?.(buildPayload({ nextDirection })).catch(() => {});
  }

  function handleReset() {
    lastAppliedSearchRef.current = "";
    if (search) {
      setSearch("");
    }
    onResetExtraFilters?.();

    const clearedExtra = {};
    for (const key of Object.keys(extraFilters)) {
      clearedExtra[key] = undefined;
    }

    crud
      ?.setFilters?.(
        buildPayload({
          nextSearch: "",
          nextExtraFilters: clearedExtra,
        }),
      )
      .catch(() => {});
  }

  const showReset = Boolean(search.trim() || hasExtraFilters);

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {searchFields.length > 0 && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-9 w-64 rounded border border-outline bg-surface px-2.5 text-xs sm:w-72"
          />
        )}
        {children}
        {showReset && (
          <button
            type="button"
            onClick={handleReset}
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface-variant hover:bg-surface-container"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {sortOptions.length > 0 && (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-on-surface-variant">Ordenar por:</span>
          <select
            aria-label="Ordenar por"
            value={order}
            onChange={handleOrderChange}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDirectionToggle}
            title={
              direction === "ASC" ? "Orden ascendente" : "Orden descendente"
            }
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface hover:bg-surface-container"
          >
            <i
              className={`bi ${direction === "ASC" ? "bi-sort-alpha-down" : "bi-sort-alpha-up"}`}
              aria-hidden="true"
            />
          </button>
        </div>
      )}
    </div>
  );
}
