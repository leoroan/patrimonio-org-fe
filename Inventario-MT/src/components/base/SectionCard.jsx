// Contenedor semántico mínimo para agrupar formularios, tablas o paneles relacionales.
export default function SectionCard({ title, subtitle, actions, children }) {
  return (
    <section className="space-y-3 rounded border border-outline bg-surface p-4">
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

