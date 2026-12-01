// Indicador de actividad accesible para navegación y formularios.
// Sin animación de bucle continuo ni esquinas tipo píldora, según el sistema de diseño.
export default function LoadingSpinner({ label = "Cargando" }) {
  return (
    <div role="status" className="inline-flex items-center gap-2 text-sm text-on-surface-variant">
      <span
        aria-hidden="true"
        className="size-5 rounded-sm border-2 border-border border-t-primary"
      />
      <span>{label}</span>
    </div>
  );
}
