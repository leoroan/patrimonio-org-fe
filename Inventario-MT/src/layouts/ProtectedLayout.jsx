// Layout de la sección protegida; el loader de cada ruta decide si existe una sesión válida.
import { Outlet } from "react-router";

// Mantiene el contenido privado separado para poder añadir estructura específica más adelante.
export default function ProtectedLayout() {
  return <Outlet />;
}
