// Pie de página compartido con un año que se actualiza automáticamente.
// Presenta información neutral para que el diseño pueda reemplazarse sin cambiar la estructura.
import { env } from "@/lib/env";

export default function Footer() {
  return (
    <footer className="border-t border-outline bg-surface px-4 py-4 text-center text-xs text-on-surface-variant">
      © {new Date().getFullYear()} — {typeof env !== "undefined" && env.appName ? env.appName : "Inventario MT"}
    </footer>
  );
}
