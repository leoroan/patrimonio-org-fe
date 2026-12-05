// Skeleton reutilizable para páginas de detalle (PageHeader + SectionCard) durante la carga inicial.
export default function DetailSkeleton({ cards = 2 }) {
  return (
    <div
      className="space-y-6 animate-pulse"
      role="status"
      aria-label="Cargando detalle..."
    >
      {/* PageHeader skeleton */}
      <div className="space-y-2 border-b border-outline pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="h-3 w-36 rounded bg-surface-container-highest" />
            <div className="h-3 w-24 rounded bg-surface-container-highest" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-7 w-20 rounded bg-surface-container-highest" />
            <div className="h-7 w-24 rounded bg-surface-container-highest" />
          </div>
        </div>
        <div className="h-7 w-72 rounded bg-surface-container-highest" />
        <div className="h-4 w-full max-w-2xl rounded bg-surface-container-high" />
      </div>

      {/* Main detail SectionCard skeleton */}
      <div className="space-y-4 rounded border border-outline bg-surface p-4">
        <div className="border-b border-outline-variant pb-2">
          <div className="h-5 w-44 rounded bg-surface-container-highest" />
        </div>
        <div className="grid gap-4 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-16 rounded bg-surface-container-high" />
              <div className="h-4 w-24 rounded bg-surface-container-highest" />
            </div>
          ))}
        </div>
      </div>

      {/* Additional SectionCard skeletons */}
      {Array.from({ length: Math.max(0, cards - 1) }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-3 rounded border border-outline bg-surface p-4"
        >
          <div className="space-y-1.5 border-b border-outline-variant pb-2">
            <div className="h-5 w-56 rounded bg-surface-container-highest" />
            <div className="h-3 w-80 rounded bg-surface-container-high" />
          </div>
          <div className="space-y-2">
            <div className="h-9 w-full rounded bg-surface-container-high" />
            <div className="h-9 w-full rounded bg-surface-container-high" />
            <div className="h-9 w-3/4 rounded bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}
