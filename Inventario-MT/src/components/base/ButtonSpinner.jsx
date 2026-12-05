// Spinner inline reutilizable para botones durante envíos o mutaciones.
export default function ButtonSpinner({ className = "" }) {
  return (
    <i
      className={`bi bi-arrow-repeat animate-spin ${className}`.trim()}
      aria-hidden="true"
    />
  );
}
