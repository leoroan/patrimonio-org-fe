// Marco común de la SPA: menú lateral fijo, barra superior, área de trabajo y pie de página.
import { useEffect, useState } from "react";
import {
  Form,
  Outlet,
  useLocation,
  useNavigation,
  useRouteLoaderData,
} from "react-router";
import { env } from "@/lib/env";
import { UiModeProvider } from "@/features/ui-mode";
import Navbar from "@/components/Navbar";
import Sidebar from "@/components/Sidebar";
import Footer from "@/components/Footer";

// Renderiza la estructura compartida y mantiene visible la navegación durante cambios de ruta.
export default function RootLayout() {
  const location = useLocation();
  const [mobileMenuOpenPath, setMobileMenuOpenPath] = useState(null);
  const mobileMenuOpen = mobileMenuOpenPath === location.pathname;
  const navigation = useNavigation();
  const isNavigating = navigation.state !== "idle";
  const session = useRouteLoaderData("root");

  // El título HTML acompaña el nombre configurado sin acoplar páginas al archivo index.html.
  useEffect(() => {
    document.title = env.appName;
  }, []);

  return (
    <UiModeProvider>
      <div className="flex min-h-screen bg-background text-on-surface">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpenPath(null)}
        />
        <div className="flex flex-1 flex-col lg:ml-64">
          <Navbar onOpenMenu={() => setMobileMenuOpenPath(location.pathname)} />
        <div
          className="relative h-0.5 w-full overflow-hidden bg-transparent"
          aria-hidden={!isNavigating}
        >
          {isNavigating && (
            <div
              role="progressbar"
              aria-label="Cargando página"
              className="h-full w-1/2 bg-primary animate-nav-progress"
            />
          )}
        </div>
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
        <main
          className={`flex-1 overflow-y-auto bg-background px-4 py-6 transition-opacity duration-150 md:px-8 ${
            isNavigating ? "pointer-events-none opacity-55" : "opacity-100"
          }`}
        >
          {session?.sessionForbidden ? (
            <section
              className="mx-auto my-12 max-w-md rounded-xl border border-outline-variant bg-surface p-6 text-center shadow-sm"
              role="alert"
            >
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-error/10 text-error">
                <i
                  className="bi bi-shield-exclamation text-xl"
                  aria-hidden="true"
                />
              </div>
              <h1 className="text-xl font-semibold text-on-surface">
                Tu cuenta no tiene permisos asignados
              </h1>
              <p className="mt-2 text-sm text-on-surface-variant">
                Iniciaste sesión correctamente, pero todavía no tenés un rol o
                permisos habilitados para operar en el sistema. Contactá a un
                administrador para solicitar acceso o cerrá sesión para ingresar
                con otra cuenta.
              </p>
              <Form method="post" action="/logout" className="mt-6">
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <i className="bi bi-box-arrow-right text-sm" aria-hidden="true" />
                  <span>Cerrar sesión</span>
                </button>
              </Form>
            </section>
          ) : (
            <div key={location.pathname} className="animate-route-in">
              <Outlet />
            </div>
          )}
        </main>
        <Footer />
      </div>
    </div>
    </UiModeProvider>
  );
}
