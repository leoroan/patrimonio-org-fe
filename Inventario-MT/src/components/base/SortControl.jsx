// Control compacto reutilizable de ordenamiento (campo + dirección ASC/DESC) consistente con TableToolbar.
export default function SortControl({
  options = [],
  order = "",
  direction = "ASC",
  onOrderChange,
  onDirectionToggle,
  compact = false,
  className = "",
}) {
  if (!Array.isArray(options) || options.length === 0) return null;

  const heightClass = compact ? "h-8" : "h-9";
  const isAsc = String(direction).toUpperCase() !== "DESC";

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <span className="text-xs text-on-surface-variant">Ordenar por:</span>
      <select
        aria-label="Ordenar por"
        value={order}
        onChange={(e) => onOrderChange?.(e.target.value)}
        className={`${heightClass} rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => onDirectionToggle?.()}
        title={isAsc ? "Orden ascendente" : "Orden descendente"}
        aria-label={isAsc ? "Orden ascendente" : "Orden descendente"}
        className={`${heightClass} rounded border border-outline bg-surface px-2.5 text-xs text-on-surface hover:bg-surface-container focus-ring`}
      >
        <i
          className={`bi ${isAsc ? "bi-sort-alpha-down" : "bi-sort-alpha-up"}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
