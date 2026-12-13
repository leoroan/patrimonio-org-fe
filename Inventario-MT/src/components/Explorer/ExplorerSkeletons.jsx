// Skeletons institucionales e indicadores inline para vistas y modales de Modo Fácil.
// Aplican umbral de aparición (delay) para evitar el parpadeo en respuestas rápidas (< 180 ms).
import { useEffect, useState } from "react";
import ButtonSpinner from "@/components/base/ButtonSpinner";

const DEFAULT_SKELETON_DELAY_MS = 180;

function useDelayedVisibility(delayMs = DEFAULT_SKELETON_DELAY_MS) {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return undefined;
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  return visible;
}

export function InlineTextSkeleton({ widthClass = "w-24", className = "" }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-3.5 align-middle animate-pulse rounded bg-surface-container-highest ${widthClass} ${className}`.trim()}
    />
  );
}

export function FetchingBadge({
  label = "Actualizando...",
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}) {
  const visible = useDelayedVisibility(delayMs);
  if (!visible) return null;

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface-variant"
    >
      <ButtonSpinner className="text-primary" />
      <span>{label}</span>
    </span>
  );
}

export function CardListSkeleton({
  count = 4,
  variant = "bien",
  label = "Cargando resultados...",
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}) {
  const visible = useDelayedVisibility(delayMs);
  if (!visible) return null;
  if (variant === "timeline") {
    return (
      <div
        role="status"
        aria-label={label}
        className="relative space-y-3 border-l-2 border-outline-variant pl-4 animate-pulse"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="relative rounded border border-outline-variant bg-surface p-3.5"
          >
            <span
              aria-hidden="true"
              className="absolute -left-5.5 top-4 h-2.5 w-2.5 rounded-full border-2 border-surface bg-surface-container-highest"
            />
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="h-5 w-24 rounded bg-surface-container-highest" />
                  <div className="h-3.5 w-20 rounded bg-surface-container-high" />
                </div>
                <div className="h-4 w-2/3 max-w-md rounded bg-surface-container-highest" />
                <div className="h-3 w-1/2 max-w-sm rounded bg-surface-container-high" />
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <div className="h-7 w-20 rounded bg-surface-container-high" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div role="status" aria-label={label} className="space-y-2 animate-pulse">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between gap-2.5 rounded border border-outline-variant bg-surface p-3.5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-4 w-56 max-w-full rounded bg-surface-container-highest" />
              <div className="h-3 w-40 max-w-full rounded bg-surface-container-high" />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="h-8 w-24 rounded bg-surface-container-highest" />
              <div className="h-8 w-20 rounded bg-surface-container-high" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div role="status" aria-label={label} className="space-y-2 animate-pulse">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between gap-3 rounded border border-outline-variant bg-surface p-3.5 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="h-5 w-20 rounded bg-surface-container-highest" />
              <div className="h-5 w-24 rounded bg-surface-container-high" />
              <div className="h-5 w-28 rounded bg-surface-container-high" />
            </div>
            <div className="h-4 w-3/4 max-w-md rounded bg-surface-container-highest" />
            <div className="h-3 w-1/2 max-w-xs rounded bg-surface-container-high" />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="h-8 w-24 rounded bg-surface-container-highest" />
            <div className="h-8 w-28 rounded bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function GridCardsSkeleton({
  count = 6,
  label = "Cargando elementos...",
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}) {
  const visible = useDelayedVisibility(delayMs);
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label={label}
      className="grid gap-2 sm:grid-cols-2 animate-pulse"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-1.5 rounded border border-outline-variant bg-surface-container-low p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-2/3 rounded bg-surface-container-highest" />
            <div className="h-3.5 w-3.5 shrink-0 rounded bg-surface-container-high" />
          </div>
          <div className="h-3 w-1/2 rounded bg-surface-container-high" />
        </div>
      ))}
    </div>
  );
}

export function QuickModalBodySkeleton({
  showList = false,
  label = "Cargando ficha...",
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}) {
  const visible = useDelayedVisibility(delayMs);
  if (!visible) return null;

  return (
    <div role="status" aria-label={label} className="space-y-4 animate-pulse">
      {/* Tarjeta de identificación (<dl>) */}
      <div className="space-y-2.5 rounded border border-outline-variant bg-surface-container-low p-3.5">
        <div className="h-3 w-36 rounded bg-surface-container-highest" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-1">
              <div className="h-2.5 w-16 rounded bg-surface-container-high" />
              <div className="h-3.5 w-24 rounded bg-surface-container-highest" />
            </div>
          ))}
        </div>
      </div>

      {/* Tarjetas de 2 columnas (Ubicación / Custodia o Trabajo / Jefatura) */}
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2 rounded border border-outline bg-surface p-3.5"
          >
            <div className="h-3 w-32 rounded bg-surface-container-high" />
            <div className="h-4 w-44 rounded bg-surface-container-highest" />
            <div className="h-3 w-36 rounded bg-surface-container-high" />
          </div>
        ))}
      </div>

      {/* Lista opcional de bienes/asignaciones */}
      {showList && (
        <div className="space-y-2 rounded border border-outline bg-surface p-3.5">
          <div className="h-3 w-44 rounded bg-surface-container-high" />
          <div className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container-low">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="space-y-1.5">
                  <div className="h-3.5 w-48 rounded bg-surface-container-highest" />
                  <div className="h-3 w-32 rounded bg-surface-container-high" />
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-7 w-14 rounded bg-surface-container-high" />
                  <div className="h-7 w-16 rounded bg-surface-container-highest" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
