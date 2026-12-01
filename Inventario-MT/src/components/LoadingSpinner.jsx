// Indicador de actividad accesible para navegación y formularios.
// El mensaje se anuncia como estado para lectores de pantalla.
export default function LoadingSpinner({ label = "Cargando" }) {
  return (
    <div role="status" className="inline-flex items-center gap-2 text-sm text-muted">
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-border border-t-primary"
      />
      <span>{label}</span>
    </div>
  );
}
