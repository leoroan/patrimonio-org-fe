import { useAutoFocusSection } from "../hooks/useAutoFocusSection";

// Mensaje de error reutilizable con semántica de alerta para tecnologías de asistencia.
export default function ErrorMessage({ message }) {
  const { ref, isHighlighted } = useAutoFocusSection(message, {
    block: "center",
  });

  if (!message) return null;

  return (
    <p
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={`scroll-mt-20 rounded border border-error bg-error-container p-4 text-sm text-error outline-none transition-shadow ${
        isHighlighted ? "ring-2 ring-error/50" : ""
      }`}
    >
      {message}
    </p>
  );
}
