// Encabezado estructural base para vistas de subdominio, preparado para reemplazo visual posterior.
import { Link } from "react-router";

export default function PageHeader({
  subdomain,
  title,
  description,
  backTo,
  backLabel = "Volver al listado",
  actions,
}) {
  return (
    <header className="space-y-2 border-b border-outline pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
          {subdomain && (
            <span className="font-semibold uppercase tracking-wider text-primary">
              {subdomain}
            </span>
          )}
          {backTo && (
            <Link to={backTo} className="underline hover:text-primary">
              {backLabel}
            </Link>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <h1 className="text-2xl font-semibold text-on-surface">{title}</h1>
      {description && (
        <p className="max-w-3xl text-sm text-on-surface-variant">{description}</p>
      )}
    </header>
  );
}

