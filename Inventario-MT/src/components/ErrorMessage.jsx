// Mensaje de error reutilizable con semántica de alerta para tecnologías de asistencia.
export default function ErrorMessage({ message }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded border border-error bg-error-container p-4 text-sm text-error"
    >
      {message}
    </p>
  );
}
