import { useAutoFocusSection } from "../../hooks/useAutoFocusSection";

// Contenedor semántico mínimo para agrupar formularios, tablas o paneles relacionales.
export default function SectionCard({
  title,
  subtitle,
  actions,
  focusKey,
  children,
}) {
  const { ref, isHighlighted } = useAutoFocusSection(focusKey, {
    block: "start",
  });

  return (
    <section
      ref={focusKey !== undefined ? ref : undefined}
      tabIndex={focusKey !== undefined ? -1 : undefined}
      className={`scroll-mt-20 space-y-3 rounded border border-outline bg-surface p-4 outline-none transition-shadow ${
        isHighlighted ? "ring-2 ring-primary/50" : ""
      }`}
    >
      {(title || subtitle || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-outline-variant pb-2">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-on-surface">{title}</h2>
            )}
            {subtitle && (
              <p className="text-xs text-on-surface-variant">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

