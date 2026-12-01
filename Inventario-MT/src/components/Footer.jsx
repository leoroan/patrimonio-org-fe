// Pie de página compartido con un año que se actualiza automáticamente.
// Presenta información neutral para que el diseño pueda reemplazarse sin cambiar la estructura.
export default function Footer() {
  return (
    <footer className="border-t border-border px-4 py-5 text-center text-sm text-muted">
      © {new Date().getFullYear()} — Aplicación de ejemplo
    </footer>
  );
}
