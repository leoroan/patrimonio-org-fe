// Marco común de la SPA: menú lateral fijo, barra superior, área de trabajo y pie de página.
import { useEffect, useState } from "react";
import {
  Outlet,
  useLocation,
  useNavigation,
  useRouteLoaderData,
} from "react-router";
import { env } from "@/lib/env";
import Navbar from "@/components/Navbar";
import Sidebar from "@/components/Sidebar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";

// Renderiza la estructura compartida y mantiene visible la navegación durante cambios de ruta.
export default function RootLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigation = useNavigation();
  const isNavigating = navigation.state !== "idle";
  const session = useRouteLoaderData("root");

  // El título HTML acompaña el nombre configurado sin acoplar páginas al archivo index.html.
  useEffect(() => {
    document.title = env.appName;
  }, []);

  // Cierra el cajón lateral automáticamente cuando cambia la ruta activa.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen bg-background text-on-surface">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex flex-1 flex-col lg:ml-64">
        <Navbar onOpenMenu={() => setMobileMenuOpen(true)} />
        {isNavigating && (
          <div className="mx-auto w-full max-w-5xl px-4 pt-3">
            <LoadingSpinner label="Cargando página" />
          </div>
        )}
        {session?.sessionUnavailable && (
          <p
            className="mx-auto mt-4 w-full max-w-5xl rounded border border-outline px-4 py-3 text-sm"
            role="status"
          >
            No se pudo verificar la sesión porque el servidor no está disponible.
            Las páginas públicas siguen funcionando; se requiere que el backend
            esté iniciado.
          </p>
        )}
        <main className="flex-1 overflow-y-auto bg-background px-4 py-6 md:px-8">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
