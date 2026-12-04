// Componente de paginación reutilizable con variantes normal y compacta (small).
import { useMemo } from "react";

const DEFAULT_LIMIT_OPTIONS = [10, 20, 50, 100];

function buildPageRange(current, totalPages, siblingCount = 1) {
  if (totalPages <= 1) return [1];

  const maxVisible = siblingCount * 2 + 5;
  if (totalPages <= maxVisible) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const leftSibling = Math.max(current - siblingCount, 1);
  const rightSibling = Math.min(current + siblingCount, totalPages);

  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < totalPages - 1;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + siblingCount * 2;
    const leftRange = Array.from({ length: leftCount }, (_, i) => i + 1);
    return [...leftRange, "ellipsis-right", totalPages];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + siblingCount * 2;
    const rightRange = Array.from(
      { length: rightCount },
      (_, i) => totalPages - rightCount + 1 + i,
    );
    return [1, "ellipsis-left", ...rightRange];
  }

  const middleRange = Array.from(
    { length: rightSibling - leftSibling + 1 },
    (_, i) => leftSibling + i,
  );
  return [1, "ellipsis-left", ...middleRange, "ellipsis-right", totalPages];
}

export function Pagination({
  pagination,
  size = "normal",
  onPageChange,
  onLimitChange,
  limitOptions = DEFAULT_LIMIT_OPTIONS,
  loading = false,
  hideIfSinglePage = false,
  className = "",
}) {
  const total = Number(pagination?.total ?? 0);
  const pages = Math.max(1, Number(pagination?.pages ?? 1));
  const current = Math.min(Math.max(1, Number(pagination?.current ?? 1)), pages);
  const limit = Math.max(1, Number(pagination?.limit ?? 10));

  const pageItems = useMemo(
    () => buildPageRange(current, pages, size === "small" ? 0 : 1),
    [current, pages, size],
  );

  if (!pagination || total <= 0) {
    return null;
  }

  if (hideIfSinglePage && pages <= 1) {
    return null;
  }

  const from = (current - 1) * limit + 1;
  const to = Math.min(current * limit, total);
  const isFirst = current <= 1;
  const isLast = current >= pages;

  function goTo(targetPage) {
    if (loading || !onPageChange) return;
    const clamped = Math.min(Math.max(1, targetPage), pages);
    if (clamped !== current) {
      onPageChange(clamped);
    }
  }

  if (size === "small") {
    return (
      <nav
        aria-label="Paginación"
        className={`flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-2 text-xs text-on-surface-variant ${className}`}
      >
        <span className="tabular-nums">
          {from}–{to} de {total} · Pág. {current}/{pages}
        </span>

        {pages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => goTo(current - 1)}
              disabled={loading || isFirst}
              aria-label="Página anterior"
              title="Página anterior"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
            >
              <i className="bi bi-chevron-left text-[11px]" aria-hidden="true" />
            </button>

            {pageItems.map((entry) => {
              if (typeof entry !== "number") {
                return (
                  <span
                    key={entry}
                    className="px-1 text-on-surface-variant select-none"
                    aria-hidden="true"
                  >
                    …
                  </span>
                );
              }
              const active = entry === current;
              return (
                <button
                  key={entry}
                  type="button"
                  onClick={() => goTo(entry)}
                  disabled={loading}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-7 min-w-7 items-center justify-center rounded border px-1.5 text-xs tabular-nums ${
                    active
                      ? "border-primary bg-primary-container font-semibold text-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container-low"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {entry}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => goTo(current + 1)}
              disabled={loading || isLast}
              aria-label="Página siguiente"
              title="Página siguiente"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
            >
              <i className="bi bi-chevron-right text-[11px]" aria-hidden="true" />
            </button>
          </div>
        )}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Paginación"
      className={`mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-3 text-xs text-on-surface-variant ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Mostrando <strong className="text-on-surface">{from}–{to}</strong> de{" "}
          <strong className="text-on-surface">{total}</strong>
        </span>

        {typeof onLimitChange === "function" && (
          <label className="inline-flex items-center gap-1.5">
            <span>Por página</span>
            <select
              value={limit}
              disabled={loading}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              aria-label="Registros por página"
              className="h-8 rounded border border-outline bg-surface px-2 text-xs text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              {limitOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => goTo(1)}
            disabled={loading || isFirst}
            aria-label="Primera página"
            title="Primera página"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
          >
            <i className="bi bi-chevron-double-left text-xs" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => goTo(current - 1)}
            disabled={loading || isFirst}
            aria-label="Página anterior"
            title="Página anterior"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
          >
            <i className="bi bi-chevron-left text-xs" aria-hidden="true" />
          </button>

          {pageItems.map((entry) => {
            if (typeof entry !== "number") {
              return (
                <span
                  key={entry}
                  className="px-1.5 text-on-surface-variant select-none"
                  aria-hidden="true"
                >
                  …
                </span>
              );
            }
            const active = entry === current;
            return (
              <button
                key={entry}
                type="button"
                onClick={() => goTo(entry)}
                disabled={loading}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded border px-2 text-xs tabular-nums ${
                  active
                    ? "border-primary bg-primary-container font-semibold text-primary"
                    : "border-outline bg-surface text-on-surface hover:bg-surface-container-low"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {entry}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => goTo(current + 1)}
            disabled={loading || isLast}
            aria-label="Página siguiente"
            title="Página siguiente"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
          >
            <i className="bi bi-chevron-right text-xs" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => goTo(pages)}
            disabled={loading || isLast}
            aria-label="Última página"
            title="Última página"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline bg-surface text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-40"
          >
            <i className="bi bi-chevron-double-right text-xs" aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}

export default Pagination;
