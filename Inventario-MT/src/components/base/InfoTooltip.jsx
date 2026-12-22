// Tooltip informativo accesible alineado al sistema de diseño institucional.
import { useId } from "react";

export default function InfoTooltip({
  text,
  children,
  position = "top",
  align = "center",
  label = "Más información",
  className = "",
}) {
  const tooltipId = useId();
  const content = children ?? text;

  if (!content) return null;

  const verticalClasses =
    position === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5";

  const horizontalClasses =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <span
      className={`group/tooltip relative inline-flex shrink-0 items-center align-middle ${className}`.trim()}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={tooltipId}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="focus-ring inline-flex h-4 w-4 items-center justify-center rounded text-on-surface-variant hover:text-primary"
      >
        <i className="bi bi-info-circle text-xs leading-none" aria-hidden="true" />
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none invisible absolute z-50 w-64 max-w-[min(18rem,calc(100vw-2rem))] rounded border border-outline bg-surface p-2.5 text-left text-[11px] font-normal leading-relaxed text-on-surface opacity-0 shadow-md transition-opacity duration-150 group-hover/tooltip:visible group-hover/tooltip:opacity-100 group-focus-within/tooltip:visible group-focus-within/tooltip:opacity-100 ${verticalClasses} ${horizontalClasses}`}
      >
        {content}
      </span>
    </span>
  );
}
