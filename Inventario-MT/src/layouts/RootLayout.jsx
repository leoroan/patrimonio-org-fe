// Marco común de la SPA: navegación, indicador global, contenido de ruta y pie de página.
import { useEffect } from "react";
import { Outlet, useNavigation, useRouteLoaderData } from "react-router";
import { env } from "@/lib/env";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";

// Renderiza la estructura compartida y mantiene visible la navegación durante cambios de ruta.
export default function RootLayout() {
  const navigation = useNavigation();
  const isNavigating = navigation.state !== "idle";
  const session = useRouteLoaderData("root");

  // El título HTML acompaña el nombre configurado sin acoplar páginas al archivo index.html.
  useEffect(() => {
    document.title = env.appName;
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-surface text-text">
      <Navbar />
      {isNavigating && (
        <div className="mx-auto w-full max-w-5xl px-4 pt-3">
          <LoadingSpinner label="Cargando página" />
        </div>
      )}
      {session?.sessionUnavailable && (
        <p
          className="mx-auto mt-4 w-full max-w-5xl rounded border border-border px-4 py-3 text-sm"
          role="status"
        >
          No se pudo verificar la sesión porque el servidor no está disponible.
          Las páginas públicas siguen funcionando; el login y el perfil
          requieren que el backend esté iniciado.
        </p>
      )}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
